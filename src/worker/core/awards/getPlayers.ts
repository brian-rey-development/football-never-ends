import { PLAYER_STATS_TABLES } from "../../../common/statsTables.ts";
import type {
	AwardInfoIndividual,
	AwardPlayer,
	PlayerAward,
} from "../../../common/types/awards.ts";
import type { Game } from "../../../common/types/game.ts";
import type { Player } from "../../../common/types/player.ts";
import type { PlayerStatAttr } from "../../../common/types/playerFormat.ts";
import type { TeamSeason } from "../../../common/types/team.ts";
import type { NonEmptyArray } from "@fne/kernel";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import getLeaderRequirements, {
	getLeaderRequirementsStats,
} from "../season/getLeaderRequirements.ts";
import { idb } from "../../db/idb.ts";
import { getActiveSeasonSelector } from "../../db/merged/players.ts";
import { PHASE, getPlayerStatsTableStats } from "../../../common/constants.ts";
import { last } from "@fne/kernel";
import { loadUserScoutingLevel } from "../scouting/estimate/levels.ts";
import {
	derivedPlayerStatKeys,
	processPlayerStats,
} from "../../util/processPlayerStats.ts";
import playerStats, { SKIP_PLAYER_STATS } from "../player/stats.ts";
import { formatAll } from "../player/format/index.ts";

// tid gets added from root of AwardPlayer2 - that is the only tid we need to pass in to processPlayers, because otherwise we assume we have the actual stats available
export type FormulaVariableSets = {
	normal: Set<string>;
	playoffSeries: Set<string>;
};

export type StatOverridesByMatchup = Record<
	string,
	Record<
		number,
		AwardPlayer["statOverrides"] & {
			tid: number;
		}
	>
>;

const BOTH_AWARD_STATS_SKIP = new Set(["qbRec"]);

const AWARD_STATS: PlayerStatAttr[] = [
	...(["keyStats"] as const),

	// Anything that appears in a player stats table
	...Object.values(PLAYER_STATS_TABLES).flatMap((x) =>
		getPlayerStatsTableStats(x.stats),
	),

	// A few extra that don't
	...(["totTD"] as const),
];
const AWARD_STATS_SPECIAL = [
	"seasonFraction",
	"teamGp",
	"winp",
	"numWon",
	"numWonConsecutive",
];
export const AWARD_STATS_ALL = [...AWARD_STATS, ...AWARD_STATS_SPECIAL].filter(
	(key) => !BOTH_AWARD_STATS_SKIP.has(key),
);

const PLAYOFF_SERIES_AWARD_STATS_SKIP = new Set(["min"]);

const PLAYOFF_SERIES_AWARD_STATS_RAW = playerStats.raw.filter(
	(key) =>
		!SKIP_PLAYER_STATS.has(key) &&
		!PLAYOFF_SERIES_AWARD_STATS_SKIP.has(key) &&
		!key.startsWith("opp"),
);
const PLAYOFF_SERIES_AWARD_STATS_DERIVED = derivedPlayerStatKeys.filter(
	(key) =>
		!PLAYOFF_SERIES_AWARD_STATS_SKIP.has(key) &&
		!BOTH_AWARD_STATS_SKIP.has(key) &&
		key !== "age",
);
const PLAYOFF_SERIES_AWARD_STATS = [
	...PLAYOFF_SERIES_AWARD_STATS_RAW,
	...PLAYOFF_SERIES_AWARD_STATS_DERIVED,
];
const PLAYOFF_SERIES_AWARD_STATS_SPECIAL = ["won"];
export const PLAYOFF_SERIES_AWARD_STATS_ALL = [
	...PLAYOFF_SERIES_AWARD_STATS,
	...PLAYOFF_SERIES_AWARD_STATS_SPECIAL,
];

type StatRange =
	| NonNullable<AwardInfoIndividual["statRange"]>
	| "regularSeason";

type StatsRowDefined = {
	abbrev: string;
	tid: number;
	jerseyNumber: string | undefined;
	season: number;
	playoffs: boolean | "combined" | "playoffSeries" | undefined;
};

type StatsRow = StatsRowDefined & {
	[key: string]: any; // eslint-disable-line @typescript-eslint/no-explicit-any -- formula variables are only known by name at runtime and the row mixes them with team fields, so typing it means splitting the row for FormulaEvaluator
};

type CurrentStats = {
	numWon?: Record<string, number>;
	numWonConsecutive?: Record<string, number>;
	seasonFraction: number;
	teamGp: number;
	winp: number;
} & StatsRow;

const fixMax = (stats: Record<string, unknown> | undefined) => {
	if (!stats) {
		return;
	}

	for (const [key, value] of Object.entries(stats)) {
		if (key.endsWith("Max") && Array.isArray(value)) {
			stats[key] = value[0];
		}
	}
};

// Ratings that are only shown to the user, like in award races. Picking winners only needs pos.
const DISPLAY_RATINGS = ["ovr", "dovr", "skills"] as const;

type FormattedPlayer = Pick<
	Player,
	| "pid"
	| "firstName"
	| "lastName"
	| "draft"
	| "injury"
	| "born"
	| "watch"
	| "tid"
> & {
	hof: boolean;
	name: string;
	ratings: NonEmptyArray<{
		pos: string;
		season: number;
		ovr: number;
		dovr: number;
		skills: string[];
	}>;
	stats: StatsRow[];
	awards: PlayerAward[];
	careerStats?: unknown;
};

type AwardPlayerRow = Omit<FormattedPlayer, "awards" | "careerStats"> & {
	pos: string;
	currentStats: Partial<Record<StatRange, CurrentStats>>; // Would be nice to assume currentStats.regularSeason is always defined, but it's possible for a player to play in the playoffs but not the regular season...
	age: number;
	scores: Record<string, number>;
};

const getAwardPlayerStats = (variables: Set<string> | undefined) => {
	const statsFromVariables = variables
		? new Set(AWARD_STATS).intersection(variables)
		: AWARD_STATS;

	return Array.from(
		new Set([
			...statsFromVariables,
			...getLeaderRequirementsStats(
				getLeaderRequirements(),
				statsFromVariables,
			),
		]),
	);
};

const formatAwardPlayers = async (
	playersAll: Player[],
	statRanges: Set<StatRange>,
	stats: PlayerStatAttr[],
	winnersOnly: boolean,
) => {
	const seasonType = (
		["regularSeason", "playoffs", "combined"] as const
	).filter((seasonType) => statRanges.has(seasonType));

	const r: FormattedPlayer[] = await formatAll(playersAll, {
		attrs: [
			"pid",
			"name",
			"firstName",
			"lastName",
			"draft",
			"injury",
			"born",
			"watch",
			"hof",
			"tid",
			"awards",
		],
		ratings: ["pos", "season", ...(winnersOnly ? [] : DISPLAY_RATINGS)],
		stats: ["abbrev", "tid", "jerseyNumber", "season", ...stats],
		seasonType,
		fuzz: !winnersOnly,
		mergeStats: "totOnly",
	});
	return r;
};

const getProcessedPlayers = async (
	playersAll: Player[],
	statRanges: Set<StatRange>,
	variables: Set<string> | undefined,
	winnersOnly: boolean,
) => {
	const stats = getAwardPlayerStats(variables);

	const players = await formatAwardPlayers(
		playersAll,
		statRanges,
		stats,
		winnersOnly,
	);

	for (const p of players) {
		delete p.careerStats;
	}

	if (stats.some((stat) => stat.endsWith("Max"))) {
		for (const p of players) {
			for (const row of p.stats) {
				fixMax(row);
			}
		}
	}

	// Used to filter out some players here with no stats, but even a player with no stats could have some relevant awards (like if there are no awards for regularSeason or playoffs but there are for playoff series, series stats are loaded elsewhere)

	return players;
};

type RoundSeries = NonNullable<
	Awaited<ReturnType<typeof idb.merged.playoffSeries.get>>
>["series"][number];

// Some games couldn't be found, so instead see if statOverridesByMatchup has the info we need (from saved awards, like on Award Races)
const getStatsFromOverrides = (
	roundSeries: RoundSeries,
	season: number,
	abbrevsByTid: Map<number, string>,
	statOverridesByMatchup: StatOverridesByMatchup | undefined,
) => {
	const rowsByPid: Record<number, StatsRow> = {};

	if (statOverridesByMatchup) {
		for (const [matchupKey, statOverrides] of Object.entries(
			statOverridesByMatchup,
		)) {
			const [homeTid, awayTid] = JSON.parse(matchupKey) as [number, number];
			for (const series of roundSeries) {
				if (series.away?.tid === awayTid && series.home.tid === homeTid) {
					for (const [pidString, info] of Object.entries(statOverrides)) {
						const pid = Number.parseInt(pidString);
						rowsByPid[pid] = {
							...info,
							abbrev: abbrevsByTid.get(info.tid) ?? "???",
							jerseyNumber: "", // Would be nice to get this from player stats, but whatever
							season,
							playoffs: "playoffSeries",
						};
					}
				}
			}
		}
	}
	return rowsByPid;
};

const getWinningTids = (roundSeries: RoundSeries) => {
	const winningTids = new Set();
	for (const series of roundSeries) {
		if (!series.away || series.home.won > series.away.won) {
			winningTids.add(series.home.tid);
		} else if (series.away.won > series.home.won) {
			winningTids.add(series.away.tid);
		}
	}
	return winningTids;
};

const getGids = (roundSeries: RoundSeries) => {
	const gids = [];
	for (const series of roundSeries) {
		if (series.gids) {
			gids.push(...series.gids);
		}
	}
	return gids;
};

const sumSeriesStatsByPid = (
	games: Game[],
	season: number,
	abbrevsByTid: Map<number, string>,
) => {
	const tempRowsByPid: Map<
		number,
		{
			info: StatsRowDefined;
			rawStats: Record<string, unknown>;
		}
	> = new Map();

	for (const game of games) {
		for (const t of game.teams) {
			for (const p of t.players) {
				const row = tempRowsByPid.getOrInsert(p.pid, {
					info: {
						abbrev: abbrevsByTid.get(t.tid) ?? "???",
						jerseyNumber: p.jerseyNumber,
						playoffs: "playoffSeries",
						season,
						tid: t.tid,
					},
					rawStats: {},
				});

				// Need to scan all of PLAYOFF_SERIES_AWARD_STATS_RAW because we don't know which ones will be used in processPlayerStats for derived variables
				sumBoxScoreStats(row.rawStats, p, PLAYOFF_SERIES_AWARD_STATS_RAW);
			}
		}
	}

	return tempRowsByPid;
};

const getPlayoffSeriesStats = async (
	season: number,
	seriesIndex: number,
	abbrevsByTid: Map<number, string>,
	statOverridesByMatchup: StatOverridesByMatchup | undefined,
	variables: Set<string> | undefined,
) => {
	const playoffSeries = await idb.merged.playoffSeries.get(season);
	if (!playoffSeries) {
		return;
	}

	const roundSeries = playoffSeries.series.at(seriesIndex);
	if (!roundSeries) {
		return;
	}

	const winningTids = getWinningTids(roundSeries);
	const gids = getGids(roundSeries);

	const games = await idb.merged.games.getAll({ gids });

	if (games.length !== gids.length) {
		return getStatsFromOverrides(
			roundSeries,
			season,
			abbrevsByTid,
			statOverridesByMatchup,
		);
	}

	const statsForProcessPlayerStats = variables
		? new Set(PLAYOFF_SERIES_AWARD_STATS).intersection(variables)
		: PLAYOFF_SERIES_AWARD_STATS;

	const rowsByPid: Record<number, StatsRow> = {};
	const tempRowsByPid = sumSeriesStatsByPid(games, season, abbrevsByTid);

	for (const [pid, { info, rawStats }] of tempRowsByPid) {
		rowsByPid[pid] = {
			...info,
			...processPlayerStats(rawStats, statsForProcessPlayerStats),
			won: winningTids.has(info.tid) ? 1 : 0,
		};
	}

	return rowsByPid;
};

// Box scores leave out some stats that are zero, so a missing key adds nothing
export const sumBoxScoreStats = (
	totals: Record<string, unknown>,
	boxScore: Record<string, unknown>,
	keys: Iterable<string>,
) => {
	for (const key of keys) {
		totals[key] =
			((totals[key] as number | undefined) ?? 0) +
			((boxScore[key] as number | undefined) ?? 0);
	}
};

// The awards that winnersOnly allows read no other season (see assertWinnersOnlyIsSafe in processAwards), and formatting every season of every career is most of the cost of loading players, more so the older the league is
const withOnlySeason = (p: Player, season: number): Player => ({
	...p,
	stats: p.stats.filter((row) => row.season === season),
});

// A player with no stats row in the season gets no currentStats, so processAwards scores them -Infinity. See processAwards for which awards that can't change the winners of. Playoff series stats are loaded separately, so it does not hold for them.
const getPlayersWhoCanScore = (
	players: Player[],
	season: number,
	statRanges: Set<StatRange>,
) => {
	if ([...statRanges].some((statRange) => typeof statRange === "number")) {
		throw new Error("winnersOnly is not supported for playoff series awards");
	}
	return players
		.filter((p) => p.stats.some((row) => row.season === season))
		.map((p) => withOnlySeason(p, season));
};

const loadPlayers = async (
	season: number,
	statRanges: Set<StatRange>,
	variables: Set<string> | undefined,
	winnersOnly: boolean,
) => {
	const playersAll = await idb.merged.players.getAll(
		getActiveSeasonSelector(season),
	);
	if (!winnersOnly) {
		return getProcessedPlayers(playersAll, statRanges, variables, false);
	}

	// Formatting with fuzz used to load the user's scouting level for the current season and phase, and code that runs later in the same sim day relies on it being loaded
	await loadUserScoutingLevel();
	const players = getPlayersWhoCanScore(playersAll, season, statRanges);
	return getProcessedPlayers(players, statRanges, variables, true);
};

type TeamInfo = {
	cid: number;
	did: number;
	gp: number;
	seasonFraction: number;
	winp: number;
};

const getTeamInfos = (teamSeasons: TeamSeason[], season: number) => {
	const teamInfos: Record<number, TeamInfo> = {};
	for (const teamSeason of teamSeasons) {
		const gp = helpers.getTeamSeasonGp(teamSeason);
		let seasonFraction;
		if (
			season < g.get("season") ||
			(season === g.get("season") && g.get("phase") >= PHASE.PLAYOFFS)
		) {
			seasonFraction = 1;
		} else {
			seasonFraction = Math.min(1, gp / g.get("numGames"));
		}
		teamInfos[teamSeason.tid] = {
			cid: teamSeason.cid,
			did: teamSeason.did,
			gp,
			seasonFraction,
			winp: helpers.calcWinp(teamSeason),
		};
	}
	return teamInfos;
};

// First index is statRange, second is pid
const getAllPlayoffSeriesStats = async (
	season: number,
	statRanges: Set<StatRange>,
	teamSeasons: TeamSeason[],
	statOverridesByMatchup: StatOverridesByMatchup | undefined,
	variables: FormulaVariableSets | undefined,
) => {
	const playoffSeriesStats: Record<number, Record<number, StatsRow>> = {};
	for (const statRange of statRanges) {
		if (typeof statRange === "number") {
			const abbrevsByTid = new Map<number, string>();
			for (const row of teamSeasons) {
				abbrevsByTid.set(row.tid, row.abbrev);
			}
			const stats = await getPlayoffSeriesStats(
				season,
				statRange,
				abbrevsByTid,
				statOverridesByMatchup,
				variables?.playoffSeries,
			);
			if (stats) {
				playoffSeriesStats[statRange] = stats;
			}
		}
	}
	return playoffSeriesStats;
};

const findSeasonStatsRow = (
	p: FormattedPlayer,
	season: number,
	playoffs: boolean | "combined",
) => {
	return p.stats.findLast(
		(row) => row.season === season && row.playoffs === playoffs,
	);
};

const getCurrentStats = (
	p: FormattedPlayer,
	season: number,
	statRanges: Set<StatRange>,
	playoffSeriesStats: Record<number, Record<number, StatsRow>>,
) => {
	const currentStats: AwardPlayerRow["currentStats"] = {};
	for (const statRange of statRanges) {
		if (typeof statRange === "number") {
			const row = playoffSeriesStats[statRange]?.[p.pid];
			if (row) {
				currentStats[statRange] = row as CurrentStats;
			}
		} else if (statRange === "playoffs") {
			const row = findSeasonStatsRow(p, season, true);
			if (row) {
				currentStats.playoffs = row as CurrentStats;
			}
		} else if (statRange === "regularSeason") {
			const row = findSeasonStatsRow(p, season, false);
			if (row) {
				currentStats.regularSeason = row as CurrentStats;
			}
		} else if (statRange === "combined") {
			const row = findSeasonStatsRow(p, season, "combined");
			if (row) {
				currentStats.combined = row as CurrentStats;
			}
		} else {
			throw new Error("Should never happen");
		}
	}
	return currentStats;
};

// Only awards actually won in a past season count, and only first place ones if the award has a rank
const getCountedShortName = (award: PlayerAward, season: number) => {
	if (award.type !== undefined || award.season >= season) {
		return;
	}
	if (award.numTeams === undefined && award.rank !== 1) {
		return;
	}
	return award.shortName;
};

const countAwardsWon = (awards: PlayerAward[], season: number) => {
	const numWon: Record<string, number> = {};
	for (const award of awards) {
		const shortName = getCountedShortName(award, season);
		if (shortName === undefined) {
			continue;
		}

		numWon[shortName] ??= 0;
		numWon[shortName] += 1;
	}
	return numWon;
};

const countConsecutiveAwardsWon = (awards: PlayerAward[], season: number) => {
	const numWonConsecutive: Record<string, number> = {};
	for (const award of awards.toReversed()) {
		const shortName = getCountedShortName(award, season);
		if (shortName === undefined) {
			continue;
		}

		const diff = season - award.season;
		const current = numWonConsecutive[shortName] ?? 0;
		if (diff === current + 1) {
			numWonConsecutive[shortName] = diff;
		}
	}
	return numWonConsecutive;
};

// Make some teamInfo and other things available in formulas
const addFormulaVariables = ({
	currentStats,
	teamInfo,
	awards,
	season,
	variables,
}: {
	currentStats: CurrentStats;
	teamInfo: TeamInfo | undefined;
	awards: PlayerAward[];
	season: number;
	variables: FormulaVariableSets | undefined;
}) => {
	// These are regular season values but get applied to every statRange!
	currentStats.seasonFraction = teamInfo?.seasonFraction ?? 1;
	currentStats.teamGp = teamInfo?.gp ?? 0;
	currentStats.winp = teamInfo?.winp ?? 0;

	// Only add numWon/numWonConsecutive if requested
	if (
		!variables ||
		variables.normal.has("numWon") ||
		variables.playoffSeries.has("numWon")
	) {
		currentStats.numWon = countAwardsWon(awards, season);
	}
	if (
		!variables ||
		variables.normal.has("numWonConsecutive") ||
		variables.playoffSeries.has("numWonConsecutive")
	) {
		currentStats.numWonConsecutive = countConsecutiveAwardsWon(awards, season);
	}
};

const getPositionInSeason = (
	ratings: FormattedPlayer["ratings"],
	season: number,
) => {
	return (ratings.findLast((row) => row.season === season) ?? last(ratings))
		.pos;
};

const getCurrentStatsWithFormulaVariables = ({
	p,
	season,
	statRanges,
	playoffSeriesStats,
	teamInfos,
	variables,
}: {
	p: FormattedPlayer;
	season: number;
	statRanges: Set<StatRange>;
	playoffSeriesStats: Record<number, Record<number, StatsRow>>;
	teamInfos: Record<number, TeamInfo>;
	variables: FormulaVariableSets | undefined;
}) => {
	const currentStats = getCurrentStats(
		p,
		season,
		statRanges,
		playoffSeriesStats,
	);

	const teamInfo = currentStats.regularSeason
		? teamInfos[currentStats.regularSeason.tid]
		: undefined;

	for (const stats of Object.values(currentStats)) {
		if (stats) {
			addFormulaVariables({
				currentStats: stats,
				teamInfo,
				awards: p.awards,
				season,
				variables,
			});
		}
	}

	return currentStats;
};

const toAwardPlayer = (
	params: Parameters<typeof getCurrentStatsWithFormulaVariables>[0],
): AwardPlayerRow => {
	const { p, season } = params;

	// Awards are not used after here
	const { awards: _awards, careerStats: _careerStats, ...rest } = p;

	return {
		...rest,
		currentStats: getCurrentStatsWithFormulaVariables(params),
		pos: getPositionInSeason(p.ratings, season),

		// Otherwise it's always the current season
		age: season - p.born.year,

		scores: {},
	};
};

export const getPlayers = async (
	season: number,
	statRanges: Set<StatRange>,
	statOverridesByMatchup: StatOverridesByMatchup | undefined,
	variables: FormulaVariableSets | undefined,
	{ winnersOnly = false }: { winnersOnly?: boolean } = {},
) => {
	const formattedPlayers = await loadPlayers(
		season,
		statRanges,
		variables?.normal,
		winnersOnly,
	);

	// Cache some stuff for later
	const teamSeasons = await idb.merged.teamSeasons.getAll({ season });
	const teamInfos = getTeamInfos(teamSeasons, season);

	const playoffSeriesStats = await getAllPlayoffSeriesStats(
		season,
		statRanges,
		teamSeasons,
		statOverridesByMatchup,
		variables,
	);

	const players = formattedPlayers.map((p) =>
		toAwardPlayer({
			p,
			season,
			statRanges,
			playoffSeriesStats,
			teamInfos,
			variables,
		}),
	);

	return { players, teamInfos };
};
