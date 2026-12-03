import type { CollegeSeason, CollegeTeam } from "@fne/college";
import type { Player } from "../../common/types/player.ts";
import type { RouteParams } from "@fne/contract";
import college from "../core/college/index.ts";
import type { StatLine } from "@fne/college";
import type { FactGame, SeasonFacts } from "../core/college/index.ts";
import { idb } from "../db/idb.ts";
import { defineView } from "../util/defineView.ts";
import g from "../util/g.ts";
import { validateSeason } from "../util/processInputs.ts";
import { gameRow } from "./collegeHub/scores.ts";
import {
	lookup,
	ranksBefore,
	talliesThrough,
	type ByCtid,
} from "./collegeHub/shared.ts";
import type { GameRow } from "./collegeHub/types.ts";
import { openCollege, type OpenedCollege } from "./collegePrograms.ts";

const BOX_CATEGORIES = [
	"passing",
	"rushing",
	"receiving",
	"defense",
	"kicking",
	"returns",
] as const;

export type BoxCategory = (typeof BOX_CATEGORIES)[number];
export type Stats = Readonly<Record<string, number>>;

export type BoxPlayer = {
	pid: number;
	name: string;
	pos: string;
	stats: Stats;
};

type BoxTeam = GameRow["home"] & {
	conference: string;
	// Every stat of the players' lines added up, so a figure the game does not keep for a team is one that adds up from its players
	totals: Stats;
	groups: Record<BoxCategory, BoxPlayer[]>;
};

export type BoxGame = {
	week: number;
	// A postseason round, the conference of a conference game, or the word for a game between conferences
	kind: string;
	section: string | undefined;
	neutral: boolean;
	winner: "home" | "away" | undefined;
	home: BoxTeam;
	away: BoxTeam;
};

type CollegeGameData =
	| { enabled: false }
	| { enabled: true; season: number; status: "missing" | "notKept" }
	| { enabled: true; season: number; status: "ready"; game: BoxGame };

const TIEBREAK = 0.01;
const FIELD_GOAL_RANGES = [0, 20, 30, 40, 50];
const FORMER_PLAYER = "Former player";
const NO_POSITION = "";

const n = (stats: Stats, key: string) => stats[key] ?? 0;

const tackles = (stats: Stats) =>
	n(stats, "defTckSolo") + n(stats, "defTckAst");

const kicks = (stats: Stats) =>
	FIELD_GOAL_RANGES.reduce(
		(sum, range) => sum + n(stats, `fga${range}`),
		n(stats, "xpa") + n(stats, "pnt"),
	);

type Category = {
	include: (stats: Stats) => boolean;
	rank: (stats: Stats) => number;
};

const CATEGORIES: Record<BoxCategory, Category> = {
	passing: {
		include: (s) => n(s, "pss") + n(s, "pssSk") > 0,
		rank: (s) => n(s, "pss"),
	},
	rushing: { include: (s) => n(s, "rus") > 0, rank: (s) => n(s, "rusYds") },
	receiving: { include: (s) => n(s, "tgt") > 0, rank: (s) => n(s, "recYds") },
	defense: {
		include: (s) =>
			tackles(s) + n(s, "defSk") + n(s, "defInt") + n(s, "defPssDef") > 0,
		rank: (s) => tackles(s) + TIEBREAK * (n(s, "defSk") + n(s, "defInt")),
	},
	kicking: { include: (s) => kicks(s) > 0, rank: kicks },
	returns: {
		include: (s) => n(s, "kr") + n(s, "pr") > 0,
		rank: (s) => n(s, "krYds") + n(s, "prYds"),
	},
};

const groupOf = (players: readonly BoxPlayer[], category: BoxCategory) => {
	const { include, rank } = CATEGORIES[category];
	return players
		.filter((p) => include(p.stats))
		.toSorted((a, b) => rank(b.stats) - rank(a.stats) || a.pid - b.pid);
};

export const groupPlayers = (
	players: readonly BoxPlayer[],
): Record<BoxCategory, BoxPlayer[]> => ({
	passing: groupOf(players, "passing"),
	rushing: groupOf(players, "rushing"),
	receiving: groupOf(players, "receiving"),
	defense: groupOf(players, "defense"),
	kicking: groupOf(players, "kicking"),
	returns: groupOf(players, "returns"),
});

export const totalsOf = (lines: readonly StatLine[]): Stats => {
	const totals: Record<string, number> = {};
	for (const { stats } of lines) {
		for (const [key, value] of Object.entries(stats)) {
			totals[key] = (totals[key] ?? 0) + value;
		}
	}
	return totals;
};

const winnerOf = (row: GameRow) => {
	if (row.home.pts === row.away.pts) {
		return undefined;
	}
	return row.home.pts > row.away.pts ? "home" : "away";
};

type Names = ReadonlyMap<number, { name: string; pos: string }>;

const playerOf = (line: StatLine, names: Names): BoxPlayer => ({
	pid: line.pid,
	name: names.get(line.pid)?.name ?? FORMER_PLAYER,
	pos: names.get(line.pid)?.pos ?? NO_POSITION,
	stats: line.stats,
});

const teamOf = (
	side: GameRow["home"],
	conference: string,
	lines: readonly StatLine[],
	names: Names,
): BoxTeam => {
	const own = lines.filter((line) => line.ctid === side.ctid);
	return {
		...side,
		conference,
		totals: totalsOf(own),
		groups: groupPlayers(own.map((line) => playerOf(line, names))),
	};
};

export type GameSources = {
	byCtid: ByCtid;
	doc: CollegeSeason;
	facts: SeasonFacts;
	game: FactGame;
	lines: readonly StatLine[];
	names: Names;
};

const rowOf = ({ byCtid, doc, facts, game }: GameSources) =>
	gameRow(
		byCtid,
		ranksBefore(doc, game.week),
		talliesThrough(facts.games, game.week),
		game,
	);

export const shapeGame = (src: GameSources): BoxGame => {
	const { byCtid, game, lines, names } = src;
	const row = rowOf(src);
	const side = (own: GameRow["home"]) =>
		teamOf(own, byCtid.get(own.ctid)?.conference ?? "", lines, names);
	return {
		week: game.week,
		kind: row.kind,
		section: row.section,
		neutral: game.neutral,
		winner: winnerOf(row),
		home: side(row.home),
		away: side(row.away),
	};
};

const nameOf = (p: Pick<Player, "firstName" | "lastName">) =>
	`${p.firstName} ${p.lastName}`;

const posOf = (p: Player) => p.ratings.at(-1)?.pos ?? NO_POSITION;

// Players who left college after the game have no college row, and the pro league has them if anyone does
const namesOf = async (pids: readonly number[]): Promise<Names> => {
	const found = await college.service.getPlayers(pids);
	const names = new Map(
		found.map((p) => [p.pid, { name: nameOf(p), pos: posOf(p) }]),
	);
	const gone = pids.filter((pid) => !names.has(pid));
	const pros = await Promise.all(
		gone.map((pid) => idb.merged.players.get(pid)),
	);
	for (const p of pros) {
		if (p) {
			names.set(p.pid, { name: nameOf(p), pos: posOf(p) });
		}
	}
	return names;
};

const sameAbbrev = (a: string, b: string) =>
	a.toLowerCase() === b.toLowerCase();

const gameAt = (
	facts: SeasonFacts,
	week: number,
	home: CollegeTeam | undefined,
) => facts.games.find((game) => game.week === week && game.home === home?.ctid);

const linesOf = async (season: number, game: FactGame) => {
	const result = await college.service.getWeek(season, game.week);
	const at = result?.scheduled.findIndex(
		(scheduled) => scheduled.home === game.home && scheduled.away === game.away,
	);
	return at === undefined || at < 0 ? [] : result!.games[at]!.lines;
};

const missing = (season: number): CollegeGameData => ({
	enabled: true,
	season,
	status: "missing",
});

const readyGame = async (
	opened: OpenedCollege,
	facts: SeasonFacts,
	game: FactGame,
): Promise<CollegeGameData> => {
	const lines = await linesOf(opened.season, game);
	return {
		enabled: true,
		season: opened.season,
		status: "ready",
		game: shapeGame({
			byCtid: lookup(opened.teams),
			doc: opened.doc,
			facts,
			game,
			lines,
			names: await namesOf(lines.map((line) => line.pid)),
		}),
	};
};

const openGame = async (
	opened: OpenedCollege,
	week: number,
	abbrev: string,
): Promise<CollegeGameData> => {
	const { season } = opened;
	const facts = await college.seasonFacts(season);
	if (!facts?.games.some((game) => game.week === week)) {
		return { enabled: true, season, status: "notKept" };
	}
	const home = opened.teams.find((t) => sameAbbrev(t.abbrev, abbrev));
	const game = gameAt(facts, week, home);
	return game ? readyGame(opened, facts, game) : missing(season);
};

const loadGame = async (
	season: number,
	week: number,
	abbrev: string,
): Promise<CollegeGameData> => {
	if (!g.get("collegeLeague")) {
		return { enabled: false };
	}
	const opened = await openCollege(season);
	const revealed = opened?.doc.revealedWeek ?? 0;
	return opened && week >= 1 && week <= revealed
		? openGame(opened, week, abbrev)
		: missing(season);
};

const processInputs = (params: RouteParams<"collegeGame">) => ({
	season: validateSeason(params.season),
	week: Number.parseInt(params.week),
	abbrev: params.abbrev,
});

export default defineView({
	id: "collegeGame",
	processInputs,
	load: ({ inputs, updateEvents, prevInputs }) =>
		updateEvents.has("firstRun") ||
		updateEvents.has("gameSim") ||
		updateEvents.has("newPhase") ||
		updateEvents.has("collegeWorld") ||
		inputs.season !== prevInputs?.season ||
		inputs.week !== prevInputs?.week ||
		inputs.abbrev !== prevInputs?.abbrev
			? loadGame(inputs.season, inputs.week, inputs.abbrev)
			: undefined,
});
