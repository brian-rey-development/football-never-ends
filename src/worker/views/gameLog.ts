import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import { loadPictures, type PlayerPictures } from "../util/playerPictures.ts";
import type { AllStars } from "../../common/types/allStar.ts";
import type { BoxScorePlayer, Game } from "../../common/types/game.ts";
import {
	defineView,
	keepType,
	type ViewArgs,
	type ViewInput,
} from "../util/defineView.ts";
import { DEFAULT_TEAM_COLORS, PHASE } from "../../common/constants.ts";
import { getProcessedGames } from "../util/getProcessedGames.ts";
import { recordAfter } from "./news.ts";
import type { RouteParams } from "@fne/contract";
import { validateTeam } from "../util/processInputs.ts";
import { validateSeason } from "../util/processInputs.ts";
import {
	ALL_STAR_GAME_ABBREV,
	ALL_STAR_GAME_TIDS,
	isAllStarTid,
} from "@fne/football";
import { getFormattedAll } from "../core/team/getFormatted.ts";

const processInputs = (params: RouteParams<"gameLog">) => {
	const team = validateTeam(params.team, ["special"]);

	// For the All-Star Game, the tid of the first All-Star team is used to load the All-Star games
	const tid = team === "special" ? ALL_STAR_GAME_TIDS[0] : team;

	return {
		gid: params.gid !== undefined ? Number.parseInt(params.gid) : -1,
		season: validateSeason(params.season),
		team,
		tid,
	};
};

export type TeamSeasonOverride = {
	region?: string;
	name?: string;
	abbrev?: string;
	imgURL?: string;
	imgURLSmall?: string;
	colors?: [string, string, string];
};

type BoxScoreTeam = Game["teams"][number] & TeamSeasonOverride;

export const setTeamInfo = async (
	t: BoxScoreTeam,
	i: number,
	allStars: AllStars | undefined,
	game: Pick<Game, "season" | "teams">,
	teamSeasonOverride?: TeamSeasonOverride,
) => {
	if (allStars) {
		const ind = t.tid === ALL_STAR_GAME_TIDS[0] ? 0 : 1;

		if (allStars.type === "byConf" || allStars.type === "top") {
			t.region = "";
			t.name = allStars.teamNames[ind];
		} else {
			// Covers type==="draft" and undefined type, from when draft was the only option
			t.region = "Team";
			t.name = allStars.teamNames[ind].replace("Team ", "");
		}

		if (allStars.type === "top") {
			t.abbrev = `AS${i === 0 ? 2 : 1}`;
		} else {
			t.abbrev = t.name.slice(0, 3).toUpperCase();
			if (i === 1 && t.abbrev === game.teams[0].abbrev) {
				t.abbrev = `${t.abbrev.slice(0, 2)}2`;
			}
		}

		t.imgURL = "";

		for (const p of t.players) {
			const entry = allStars.teams[ind].find((p2) => p2.pid === p.pid);
			p.abbrev = entry ? helpers.getAbbrev(entry.tid) : "";
			p.tid = entry ? entry.tid : g.get("userTid");
		}
	} else {
		const teamSeason =
			teamSeasonOverride ??
			(await idb.cache.teamSeasons.indexGet("teamSeasonsByTidSeason", [
				t.tid,
				game.season,
			]));
		if (teamSeason) {
			t.region =
				teamSeason.region ??
				(Object.hasOwn(g, "teamInfoCache")
					? g.get("teamInfoCache")[t.tid]?.region
					: "");
			t.name =
				teamSeason.name ??
				(Object.hasOwn(g, "teamInfoCache")
					? g.get("teamInfoCache")[t.tid]?.name
					: "");
			t.abbrev =
				teamSeason.abbrev ??
				(Object.hasOwn(g, "teamInfoCache")
					? g.get("teamInfoCache")[t.tid]?.abbrev
					: "");
			t.imgURL =
				teamSeason.imgURL ??
				(Object.hasOwn(g, "teamInfoCache")
					? g.get("teamInfoCache")[t.tid]?.imgURL
					: "");

			// Extra teamSeasonOverride check here because this could intentionally be undefined in the provided teamSeason
			t.imgURLSmall =
				teamSeason.imgURLSmall ??
				(Object.hasOwn(g, "teamInfoCache") && !teamSeasonOverride
					? g.get("teamInfoCache")[t.tid]?.imgURLSmall
					: undefined);
			t.colors = teamSeason.colors;
		} else if (Object.hasOwn(g, "teamInfoCache")) {
			t.region = g.get("teamInfoCache")[t.tid]?.region;
			t.name = g.get("teamInfoCache")[t.tid]?.name;
			t.abbrev = g.get("teamInfoCache")[t.tid]?.abbrev;
			t.imgURL = g.get("teamInfoCache")[t.tid]?.imgURL;
			t.imgURL = g.get("teamInfoCache")[t.tid]?.imgURL;
			t.imgURLSmall = g.get("teamInfoCache")[t.tid]?.imgURLSmall;
		} else {
			t.region = "";
			t.name = "";
			t.abbrev = "";
			t.imgURL = "";
			// imgURLSmall can be undefined. Probably imgURL should be too.
		}
	}

	if (!t.colors) {
		t.colors = DEFAULT_TEAM_COLORS;
	}
};

export const makeAbbrevsUnique = (teams: Game["teams"]) => {
	if (teams[0].abbrev === teams[1].abbrev) {
		teams[0].abbrev = `${teams[0].abbrev}2`;
		teams[1].abbrev = `${teams[1].abbrev}1`;
	}
};

// Starters first and minutes second, since min is always far less than 1000 and gs is 1 or 0. Then injured players who did not play
const boxScoreOrder = (p: BoxScorePlayer) =>
	Number(p.gs) * 100000 + Number(p.min) * 1000 - p.injury.gamesRemaining;

/**
 * Generate a box score.
 *
 * @memberOf views.gameLog
 * @param {number} gid Integer game ID for the box score (a negative number means no box score).
 * @return {Promise.Object} Resolves to an object containing the box score data (or a blank object).
 */
const boxScore = async (gid: number) => {
	const gameRaw = await idb.merged.games.get(gid);

	// If game doesn't exist (bad gid or deleted box scores), show nothing
	if (!gameRaw) {
		return { gid: -1 };
	}

	// Copy because team info is added to the game below
	const game = helpers.deepCopy(gameRaw);

	const allStarGame = isAllStarTid(game.teams[0].tid);
	let allStars: AllStars | undefined;

	if (allStarGame) {
		allStars = await idb.merged.allStars.get(game.season);

		if (!allStars) {
			return { gid: -1 };
		}
	}

	for (const i of [0, 1] as const) {
		const t = game.teams[i];
		await setTeamInfo(t, i, allStars, game);

		// Floating point errors make this off a bit
		t.min = Math.round(Number(t.min));

		// Put injured players at the bottom, then sort by GS and roster position
		t.players.sort((a, b) => boxScoreOrder(b) - boxScoreOrder(a));
	}
	makeAbbrevsUnique(game.teams);

	const wonInd = game.won.tid === game.teams[0].tid ? 0 : 1;
	const lostInd = wonInd === 0 ? 1 : 0;

	const overtimeText = helpers.overtimeText(game.overtimes, game.numPeriods);
	const overtime = overtimeText === "" ? "" : `(${overtimeText})`;

	game.numPeriods ??= 4;

	const game2 = {
		...game,
		overtime,

		// WARNING - won/lost . region/name/abbrev is used to distinguish between GameLog and LiveGame in BoxScore, so be careful if you change this!
		won: {
			...game.won,
			region: game.teams[wonInd].region,
			name: game.teams[wonInd].name,
			abbrev: game.teams[wonInd].abbrev,
			imgURL: game.teams[wonInd].imgURL,
			imgURLSmall: game.teams[wonInd].imgURLSmall,
			won: game.teams[wonInd].won,
			lost: game.teams[wonInd].lost,
			tied: game.teams[wonInd].tied,
			otl: game.teams[wonInd].otl,
			playoffs: game.teams[wonInd].playoffs,
		},
		lost: {
			...game.lost,
			region: game.teams[lostInd].region,
			name: game.teams[lostInd].name,
			abbrev: game.teams[lostInd].abbrev,
			imgURL: game.teams[lostInd].imgURL,
			imgURLSmall: game.teams[lostInd].imgURLSmall,
			won: game.teams[lostInd].won,
			lost: game.teams[lostInd].lost,
			tied: game.teams[lostInd].tied,
			otl: game.teams[lostInd].otl,
			playoffs: game.teams[lostInd].playoffs,
		},
	};

	return game2;
};

const updateTeamSeason = (inputs: ViewInput<typeof processInputs>) => {
	return {
		season: inputs.season,
		team: inputs.team,
		tid: inputs.tid,
	};
};

/**
 * Update the displayed box score, as necessary.
 *
 * If the box score is already loaded, nothing is done.
 *
 * @memberOf views.gameLog
 * @param {number} inputs.gid Integer game ID for the box score (a negative number means no box score).
 */
// Football opens the team's latest game instead of an empty box score, so the page always has something to read
const latestGid = async (tid: number, season: number) => {
	const games = await idb.merged.games.getAll({ season });
	const played = games.filter((game) =>
		game.teams.some((team) => team.tid === tid),
	);
	return played.reduce<number>(
		(latest, game) => Math.max(latest, game.gid),
		-1,
	);
};

const resolveGid = (gid: number, tid: number, season: number) =>
	gid >= 0 ? gid : latestGid(tid, season);

const sameRound = (a: Game, b: Game) =>
	a.day === b.day && !!a.playoffs === !!b.playoffs;

// The other games of the same week, as the scores strip under a finished game shows them
const otherGames = async (game: Game) => {
	const games = await idb.merged.games.getAll({ season: game.season });
	return games
		.filter(
			(other) =>
				other.gid !== game.gid &&
				other.won.tid >= 0 &&
				other.lost.tid >= 0 &&
				sameRound(other, game),
		)
		.sort((a, b) => a.gid - b.gid)
		.map(({ gid, won, lost, playoffs, overtimes, teams }) => ({
			gid,
			won: { ...won, record: recordAfter(teams, won.tid) },
			lost: { ...lost, record: recordAfter(teams, lost.tid) },
			playoffs,
			overtimes,
		}));
};

const scoreTeams = async (season: number) =>
	(
		await getFormattedAll({
			seasonAttrs: [
				"abbrev",
				"colors",
				"jersey",
				"imgURL",
				"imgURLSmall",
				"region",
				"name",
			],
			season,
			addDummySeason: true,
		})
	).map((t) => t.seasonAttrs);

type GameExtras = {
	pictures: PlayerPictures;
	results: Awaited<ReturnType<typeof otherGames>>;
	teams: Awaited<ReturnType<typeof scoreTeams>>;
};

const NO_EXTRAS: GameExtras = { pictures: {}, results: [], teams: [] };

// What the football overview shows beside the box score: faces for the leaders and the rest of the week's scores
const gameExtras = async (
	game: Game | { gid: number },
): Promise<GameExtras> => {
	if (!("teams" in game)) {
		return NO_EXTRAS;
	}
	const [pictures, results, teams] = await Promise.all([
		loadPictures(game.teams),
		otherGames(game),
		scoreTeams(game.season),
	]);
	return { pictures, results, teams };
};

const updateBoxScore = async ({
	inputs: { gid, tid, season },
	updateEvents,
	prevInputs,
}: ViewArgs<typeof processInputs>) => {
	if (
		updateEvents.has("firstRun") ||
		gid !== prevInputs?.gid ||
		(gid < 0 &&
			(tid !== prevInputs.tid ||
				season !== prevInputs.season ||
				updateEvents.has("gameSim")))
	) {
		const game = await boxScore(await resolveGid(gid, tid, season));
		return { boxScore: game, extras: await gameExtras(game) };
	}
};

export const loadAbbrevs = async (season: number) => {
	const abbrevs: Record<number, string> = {};
	for (const tid of ALL_STAR_GAME_TIDS) {
		abbrevs[tid] = ALL_STAR_GAME_ABBREV;
	}

	let loaded = false;

	// For historical seasons, look up old abbrevs
	if (g.get("season") !== season || g.get("phase") >= PHASE.PLAYOFFS) {
		const teamSeasons = await idb.merged.teamSeasons.getAll({ season });
		if (teamSeasons.length > 0) {
			for (const row of teamSeasons) {
				abbrevs[row.tid] = row.abbrev;
			}
			loaded = true;
		}
	}

	// If no old abbrevs found, or if this is the current season, use cache
	if (!loaded) {
		const teamInfoCache = g.get("teamInfoCache");
		for (const [tid, t] of teamInfoCache.entries()) {
			abbrevs[tid] = t.abbrev;
		}
	}

	return abbrevs;
};

// The list of games is added to incrementally, rather than being recomputed every time
const keepPrevOutput = {
	gamesList: keepType<{
		abbrevs: Record<number, string>;
		games: Game[];
		tid: number;
		season: number;
	}>(),
};

/**
 * Update the game log list, as necessary.
 *
 * If the game log list is already loaded, nothing is done. If the game log list is loaded and a new game has been played, update. If the game log list is not loaded, load it.
 *
 * @memberOf views.gameLog
 * @param {number} inputs.tid Team ID for the list of games (-1 for the All-Star Game).
 * @param {number} inputs.season Season for the list of games.
 * @param {number} inputs.gid Integer game ID for the box score (a negative number means no box score), which is used only for highlighting the relevant entry in the list.
 */
const updateGamesList = async ({
	inputs: { season, tid },
	updateEvents,
	prevOutput: { gamesList },
}: ViewArgs<typeof processInputs, typeof keepPrevOutput>) => {
	if (
		updateEvents.has("firstRun") ||
		!gamesList ||
		tid !== gamesList.tid ||
		season !== gamesList.season ||
		(updateEvents.has("gameSim") && season === g.get("season"))
	) {
		let games: Game[];
		let abbrevs: Record<number, string>;

		if (gamesList && (tid !== gamesList.tid || season !== gamesList.season)) {
			// Switching to a new list
			games = [];
		} else {
			games = gamesList ? gamesList.games : [];
		}

		if (!gamesList || season !== gamesList.season) {
			// Load abbrevs for this season
			abbrevs = await loadAbbrevs(season);
		} else {
			abbrevs = gamesList.abbrevs;
		}

		const newGames = await getProcessedGames({
			tid,
			season,
			loadedGames: games,
		});

		if (games.length === 0) {
			games = newGames;
		} else {
			for (let i = newGames.length - 1; i >= 0; i--) {
				games.unshift(newGames[i]!);
			}
		}

		return {
			gamesList: {
				abbrevs,
				games,
				tid,
				season,
			},
		};
	}
};

export default defineView({
	id: "gameLog",
	processInputs,
	keepPrevOutput,
	load: async (args) => {
		return Object.assign(
			{},
			await updateBoxScore(args),
			await updateGamesList(args),
			updateTeamSeason(args.inputs),
		);
	},
});
