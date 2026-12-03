import {
	COLLEGE_IDENTITY,
	collegeLogoURL,
} from "../../common/collegeIdentity.ts";
import {
	type FootballProfile,
	type ProfileCollegeSeason,
	type ProfilePerformance,
	type ProfileStatPair,
	getPositionConfig,
} from "@fne/football";
import type { CollegeSeasonRow, CollegeTeam } from "@fne/college";
import type { Player } from "../../common/types/player.ts";
import type { RouteParams } from "@fne/contract";
import college from "../core/college/index.ts";
import type { FactGame, SeasonFacts } from "../core/college/index.ts";
import type { Standing } from "@fne/college";
import { nextCollegePid, primePids, jerseyOf } from "../core/college/index.ts";
import { idb } from "../db/idb.ts";
import { defineView } from "../util/defineView.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import { steadyJerseyNumber } from "../core/player/genJerseyNumber.ts";
import { classLabelOf } from "./collegeFlagged.ts";
import { lineOf, shapeCollegeCareer } from "./footballProfile/college.ts";
import {
	getCollegePerformance,
	pidsAt,
	type CollegeGame,
} from "./footballProfile/collegePerformance.ts";
import { getFootballProfile } from "./footballProfile/index.ts";
import { getPlayerSummary } from "../core/scouting/summary.ts";
// "declared" is a player who has left college and waits for the draft, and "notEligible" one too young to leave
type CollegeStanding = Standing | "declared" | "notEligible";

type CollegeProgramRef = {
	name: string;
	abbrev: string;
	conference: string;
	logo: string | undefined;
	color: string | undefined;
	jersey: [string, string, string] | undefined;
};

type CollegeGameRow = {
	week: number;
	opponent: { name: string; abbrev: string };
	where: "home" | "away" | "neutral";
	// From his program's side
	pts: number;
	oppPts: number;
	won: boolean;
	label: string | undefined;
	// Undefined when he did not play
	line: ProfileStatPair[] | undefined;
};

type ScoutingSummary = Awaited<ReturnType<typeof getPlayerSummary>>;

// Everything the page of a player still in college shows. A player who cannot be drafted yet has no profile and no scouting, so nothing here says how good he is.
export type CollegePlayerPage = {
	pid: number;
	name: string;
	face: Player["face"];
	imgURL: string | undefined;
	jerseyNumber: string | undefined;
	pos: string;
	posName: string;
	age: number;
	heightInches: number;
	weight: number;
	hometown: string;
	program: CollegeProgramRef;
	classLabel: string;
	stars: number;
	watch: number;
	note: string | undefined;
	injury: { type: string; gamesRemaining: number };
	season: number;
	// The season of the games listed, which is the one just finished between its postseason and the next preseason
	gameSeason: number;
	eligible: boolean;
	draftYear: number;
	standing: CollegeStanding;
	// His place on the public board of the coming draft
	boardRank: number | undefined;
	seasons: ProfileCollegeSeason[];
	games: CollegeGameRow[];
	// His production in the season of the games, which any college player has whether or not a pro team may scout him
	performance: ProfilePerformance | undefined;
	profile: FootballProfile | undefined;
	scoutingReport: ScoutingSummary | undefined;
};

const NOT_FOUND = { errorMessage: "Player not found." };
// A name on an old leader board can belong to a player who left college and was never signed, whose row is gone
const LEFT_FOOTBALL = {
	errorMessage: "He has left college football and is not in the pro league.",
};
const NOT_WATCHED = 0;

const processInputs = (params: RouteParams<"collegePlayer">) => ({
	pid: params.pid === undefined ? undefined : Number.parseInt(params.pid),
});

const programOf = (team: CollegeTeam): CollegeProgramRef => ({
	name: team.name,
	abbrev: team.abbrev,
	conference: team.conference,
	logo: collegeLogoURL(team.abbrev),
	color: COLLEGE_IDENTITY[team.abbrev]?.color,
	jersey: COLLEGE_IDENTITY[team.abbrev]?.jersey,
});

const posOf = (p: Player) => p.ratings.at(-1)!.pos;

const played = (stats: Record<string, number>, key: "gp" | "gs") =>
	stats[key] ?? 0;

// The season in play has no row on his career yet, so one is made from the weeks shown so far
const rowInPlay = (p: Player, facts: SeasonFacts): CollegeSeasonRow => {
	const stats = facts.players.get(p.pid)?.stats ?? {};
	return {
		season: facts.season,
		ctid: p.collegeCareer!.ctid,
		gp: played(stats, "gp"),
		gs: played(stats, "gs"),
		stats,
		age: facts.season - p.born.year,
		sos: 0,
		share: 0,
		adjusted: 0,
		injuries: [],
	};
};

const withSeasonInPlay = (p: Player, facts: SeasonFacts | undefined) => {
	const career = p.collegeCareer!;
	const closed = career.seasons.some((row) => row.season === facts?.season);
	return !facts || closed
		? p
		: {
				...p,
				collegeCareer: {
					...career,
					seasons: [...career.seasons, rowInPlay(p, facts)],
				},
			};
};

const whereOf = (game: FactGame, ctid: number): CollegeGameRow["where"] => {
	if (game.neutral) {
		return "neutral";
	}
	return game.home === ctid ? "home" : "away";
};

const resultOf = (game: FactGame, ctid: number) => {
	const [own, other] =
		game.home === ctid
			? [game.homePts, game.awayPts]
			: [game.awayPts, game.homePts];
	return { pts: own, oppPts: other, won: own > other };
};

const opponentOf = (game: FactGame, ctid: number, teams: CollegeTeam[]) => {
	const other = game.home === ctid ? game.away : game.home;
	const team = teams.find((t) => t.ctid === other);
	return { name: team?.name ?? "", abbrev: team?.abbrev ?? "" };
};

type Stats = Record<string, number>;

// A row of the game log with the raw line it was made from, which the performance reads
type LoggedGame = CollegeGameRow & { stats: Stats | undefined };

type GameLog = {
	gameSeason: number;
	games: LoggedGame[];
	facts: SeasonFacts | undefined;
};

const lineIn = async (p: Player, season: number, week: number) => {
	const result = await college.service.getWeek(season, week);
	return result?.games
		.flatMap((game) => game.lines)
		.find((l) => l.pid === p.pid)?.stats;
};

const gameRows = async (
	p: Player,
	facts: SeasonFacts | undefined,
	teams: CollegeTeam[],
): Promise<LoggedGame[]> => {
	const ctid = p.collegeCareer!.ctid;
	const games = (facts?.games ?? []).filter(
		(game) => game.home === ctid || game.away === ctid,
	);
	const lines = await Promise.all(
		games.map((game) => lineIn(p, facts!.season, game.week)),
	);
	return games.map((game, index) => ({
		week: game.week,
		opponent: opponentOf(game, ctid, teams),
		where: whereOf(game, ctid),
		...resultOf(game, ctid),
		label: game.label,
		line: lines[index] && lineOf(posOf(p), lines[index]),
		stats: lines[index],
	}));
};

// Before his program plays a game of the season in play, the log is the one of the season just finished
const gameLog = async (
	p: Player,
	season: number,
	facts: SeasonFacts | undefined,
	teams: CollegeTeam[],
): Promise<GameLog> => {
	const current = await gameRows(p, facts, teams);
	if (current.length > 0) {
		return { gameSeason: season, games: current, facts };
	}
	const earlier = await college.seasonFacts(season - 1);
	const previous = await gameRows(p, earlier, teams);
	return previous.length > 0
		? { gameSeason: season - 1, games: previous, facts: earlier }
		: { gameSeason: season, games: current, facts };
};

const toCollegeGame = (row: LoggedGame): CollegeGame => ({
	week: row.week,
	opp: row.opponent.abbrev,
	home: row.where === "home",
	pts: row.pts,
	oppPts: row.oppPts,
	stats: row.stats,
});

const namesOf = async (pids: number[]) =>
	new Map(
		(await college.service.getPlayers(pids)).map((p) => [
			p.pid,
			`${p.firstName} ${p.lastName}`,
		]),
	);

const performanceOf = async (p: Player, team: CollegeTeam, log: GameLog) => {
	if (!log.facts) {
		return undefined;
	}
	const roster = await college.service.getRoster(log.gameSeason);
	return getCollegePerformance({
		pos: posOf(p),
		subject: {
			pid: p.pid,
			name: `${p.firstName} ${p.lastName}`,
			ctid: p.collegeCareer!.ctid,
		},
		abbrev: team.abbrev,
		season: log.gameSeason,
		facts: log.facts,
		pids: pidsAt(roster, posOf(p)),
		games: log.games.map(toCollegeGame),
		names: namesOf,
	});
};

const shapeLog = (log: GameLog) => ({
	gameSeason: log.gameSeason,
	games: log.games.map(({ stats: _stats, ...row }): CollegeGameRow => row),
});

const standingOf = async (p: Player, eligible: boolean) => {
	if (p.collegeCareer?.left) {
		return { standing: "declared" as const, boardRank: undefined };
	}
	if (!eligible) {
		return { standing: "notEligible" as const, boardRank: undefined };
	}
	const place = (await college.draftBoard()).places.get(p.pid);
	return {
		standing: place?.standing ?? ("undecided" as const),
		boardRank: place?.rank,
	};
};

// Only a player a pro team may scout is handed to the estimate model
const scoutingOf = async (p: Player, eligible: boolean) => {
	if (!eligible) {
		return { profile: undefined, scoutingReport: undefined };
	}
	const prospect = college.asProspect(p);
	return {
		profile: await getFootballProfile(prospect),
		scoutingReport: await getPlayerSummary(prospect),
	};
};

const bioOf = (p: Player, team: CollegeTeam, season: number) => ({
	pid: p.pid,
	name: `${p.firstName} ${p.lastName}`,
	face: p.face,
	imgURL: p.imgURL || undefined,
	jerseyNumber: jerseyOf(p) ?? steadyJerseyNumber(p.pid, posOf(p)),
	pos: posOf(p),
	posName: getPositionConfig(posOf(p))?.name ?? posOf(p),
	age: g.get("season") - p.born.year,
	heightInches: p.hgt,
	weight: p.weight,
	hometown: p.born.loc,
	program: programOf(team),
	classLabel: classLabelOf(p, season),
	stars: p.collegeCareer!.stars,
	watch: p.watch ?? NOT_WATCHED,
	note: p.note,
	injury: {
		type: p.injury.type,
		gamesRemaining: p.injury.gamesRemaining,
	},
});

const shapePage = async (
	p: Player,
	team: CollegeTeam,
	teams: CollegeTeam[],
): Promise<CollegePlayerPage> => {
	const season = college.currentSeason();
	const facts = await college.seasonFacts(season);
	const eligible = college.draftEligible(p);
	const career = shapeCollegeCareer(withSeasonInPlay(p, facts), teams);
	const log = await gameLog(p, season, facts, teams);
	return {
		...bioOf(p, team, season),
		season,
		eligible,
		draftYear: college.firstDraftYear(p),
		...(await standingOf(p, eligible)),
		seasons: career?.seasons ?? [],
		...shapeLog(log),
		performance: await performanceOf(p, team, log),
		...(await scoutingOf(p, eligible)),
	};
};

// Whether a college player was ever given the pid, which a pid past the last one handed out never was
const wasIssued = async (pid: number) => {
	if (!college.wasCollegePid(pid)) {
		return false;
	}
	await primePids();
	return pid < nextCollegePid();
};

const loadPage = async (pid: number | undefined) => {
	if (pid === undefined || Number.isNaN(pid)) {
		return NOT_FOUND;
	}
	if (await idb.merged.players.get(pid)) {
		return { redirectUrl: helpers.leagueUrl(["player", pid]) };
	}
	const p = await college.userPlayers.get(pid);
	if (p) {
		const teams = await college.service.getTeams();
		const team = teams.find((t) => t.ctid === p.collegeCareer?.ctid);
		return team ? { page: await shapePage(p, team, teams) } : NOT_FOUND;
	}
	return (await wasIssued(pid)) ? LEFT_FOOTBALL : NOT_FOUND;
};

export default defineView({
	id: "collegePlayer",
	processInputs,
	load: ({ inputs, updateEvents, prevInputs }) =>
		updateEvents.has("firstRun") ||
		updateEvents.has("gameSim") ||
		updateEvents.has("newPhase") ||
		updateEvents.has("playerMovement") ||
		updateEvents.has("scoutingReport") ||
		updateEvents.has("notes") ||
		inputs.pid !== prevInputs?.pid
			? loadPage(inputs.pid)
			: undefined,
});
