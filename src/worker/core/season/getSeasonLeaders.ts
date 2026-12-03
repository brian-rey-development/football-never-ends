import { PHASE, PLAYER } from "../../../common/constants.ts";
import { RATINGS } from "@fne/football";
import type { SeasonLeaders } from "../../../common/types/league.ts";
import type { PlayerStatAttr } from "../../../common/types/playerFormat.ts";
import type { Phase } from "../../../common/types/phase.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import {
	GamesPlayedCache,
	getCategoryRequirementFactors,
	playerMeetsCategoryRequirements,
} from "./leaderCategories.ts";
import { getPlayerProfileStats } from "../player/profileStats.ts";
import getLeaderRequirements, {
	getLeaderRequirementsStats,
} from "../season/getLeaderRequirements.ts";
import { NUM_SEASON_LEADERS_CACHE } from "../../db/cacheLoaders.ts";
import { actualPhase } from "../../util/actualPhase.ts";
import { formatAll } from "../player/format/index.ts";
import playerStatsFn from "../player/stats.ts";

type SeasonType = "regularSeason" | "playoffs" | "combined";

const SEASON_TYPES = ["regularSeason", "playoffs", "combined"] as const;

const seasonTypeOf = (
	playoffs: boolean | "combined" | undefined,
): SeasonType => {
	if (playoffs === "combined") {
		return "combined";
	}
	return playoffs === true ? "playoffs" : "regularSeason";
};

// Organize stats rows from player.formatAll with multiple seasonTypes (and mergeStats totOnly) by season type
export const splitRegularSeasonPlayoffsCombined = <
	Row extends {
		playoffs?: boolean | "combined";
	},
>(
	stats: readonly Row[],
) => {
	const statsByType: Partial<Record<SeasonType, Row>> = {};
	for (const row of stats) {
		statsByType[seasonTypeOf(row.playoffs)] = row;
	}
	return statsByType;
};

type StatInfo = {
	sortAscending?: true;
	sortValue?: (value: string | null) => number;
};

const getSortValue = (value: unknown, statInfo?: StatInfo) =>
	statInfo?.sortValue
		? statInfo.sortValue(value as string | null)
		: (value as number);

const isBetter = (sortValue: number, best: number, ascending?: true) =>
	ascending ? sortValue < best : sortValue > best;

const max = <Row, Value>(
	rows: Row[],
	getValue: (row: Row) => Value,
	statInfo?: StatInfo,
): Value | undefined => {
	let current: { sortValue: number; value: Value } | undefined;
	for (const row of rows) {
		const value = getValue(row);
		const sortValue = getSortValue(value, statInfo);
		const ascending = statInfo?.sortAscending;
		if (!current || isBetter(sortValue, current.sortValue, ascending)) {
			current = { sortValue, value };
		}
	}
	return current?.value;
};

const getPlayersRaw = (season: number, seasonInProgress: boolean) => {
	// If seasonInProgress, do it the fast way (ignore player deaths or whatever), because this is just transient
	if (seasonInProgress) {
		return idb.cache.players.indexGetAll("playersByTid", [
			PLAYER.FREE_AGENT,
			Infinity,
		]);
	}
	return idb.merged.players.getAll({ activeSeason: season });
};

type FormatInputs = {
	playersRaw: Awaited<ReturnType<typeof getPlayersRaw>>;
	season: number;
	regularSeasonOnly: boolean;
	stats: PlayerStatAttr[];
};

const formatPlayersWithStatsByType = async (inputs: FormatInputs) => {
	const ratings = ["ovr", "pot", ...RATINGS] as const;

	const playersWithoutStatsByType = await formatAll(inputs.playersRaw, {
		attrs: ["age"],
		// pos is for getLeaderRequirements
		ratings: ["pos", ...ratings],
		// tid is for GamesPlayedCache lookup
		stats: ["tid", ...inputs.stats],
		season: inputs.season,
		mergeStats: "totOnly",
		seasonType: inputs.regularSeasonOnly
			? ["regularSeason"]
			: [...SEASON_TYPES],
	});
	return playersWithoutStatsByType.map((p) => ({
		...p,
		statsByType: splitRegularSeasonPlayoffsCombined(p.stats),
	}));
};

type LeaderPlayers = Awaited<ReturnType<typeof formatPlayersWithStatsByType>>;

type RequirementContext = {
	gamesPlayedCache: GamesPlayedCache;
	requirementFactors: ReturnType<typeof getCategoryRequirementFactors>;
	season: number;
};

type StatLeaderParams = {
	players: LeaderPlayers;
	type: SeasonType;
	stat: PlayerStatAttr;
	statInfo: Parameters<typeof playerMeetsCategoryRequirements>[0]["cat"];
	context: RequirementContext;
};

// Ignore byPos fielding stats, too annoying to compute
const isByPosStat = (
	playerStats: Record<string, unknown>,
	stat: PlayerStatAttr,
) => Array.isArray(playerStats[stat]) && !playerStatsFn.max.includes(stat);

// A player without playoff stats has none to meet the requirements
const meetsStatRequirements = (
	p: LeaderPlayers[number],
	{ type, stat, statInfo, context }: StatLeaderParams,
) => {
	const playerStats = p.statsByType[type];
	if (!playerStats || isByPosStat(playerStats, stat)) {
		return false;
	}

	return playerMeetsCategoryRequirements({
		...context,
		career: false,
		cat: statInfo,
		p,
		playerStats,
		seasonType: type,
		statType: "totals",
	});
};

const getStatLeader = (params: StatLeaderParams) => {
	const { players, type, stat, statInfo } = params;

	return max(
		players.filter((p) => meetsStatRequirements(p, params)),
		(p) => {
			const value = p.statsByType[type]?.[stat];
			if (playerStatsFn.max.includes(stat) && Array.isArray(value)) {
				return value[0];
			}

			return value;
		},
		statInfo,
	);
};

type LeadersCache = SeasonLeaders & {
	combined: Record<string, unknown>;
};

type LeaderSetup = {
	season: number;
	requirements: ReturnType<typeof getLeaderRequirements>;
	playerProfileStats: ReturnType<typeof getPlayerProfileStats>;
	stats: PlayerStatAttr[];
	regularSeasonOnly: boolean;
};

type AddLeadersInputs = LeaderSetup & {
	leadersCache: LeadersCache;
	players: LeaderPlayers;
};

const addTypeLeaders = (
	inputs: AddLeadersInputs,
	type: SeasonType,
	context: RequirementContext,
) => {
	const { players, requirements } = inputs;
	for (const stat of inputs.playerProfileStats) {
		if (type === "regularSeason" && !requirements[stat]) {
			throw new Error(`Missing leader requirements for ${stat}`);
		}

		const statInfo = { stat, ...requirements[stat] };
		const params = { players, type, stat, statInfo, context };
		inputs.leadersCache[type][stat] = getStatLeader(params);
	}
};

const addStatLeaders = async (inputs: AddLeadersInputs) => {
	const { season } = inputs;
	const context: RequirementContext = {
		gamesPlayedCache: new GamesPlayedCache(),
		requirementFactors: getCategoryRequirementFactors(),
		season,
	};

	// "combined" comes last so loadSeasons can run for regularSeason and playoffs first, otherwise it won't work
	for (const type of SEASON_TYPES) {
		if (type !== "combined") {
			await context.gamesPlayedCache.loadSeasons([season], type === "playoffs");
		}

		if (!inputs.regularSeasonOnly || type === "regularSeason") {
			addTypeLeaders(inputs, type, context);
		}
	}
};

const saveLeadersCache = async (
	leadersCache: SeasonLeaders,
	seasonInProgress: boolean,
) => {
	if (seasonInProgress) {
		// Cache until next game sim
		local.seasonLeaders = leadersCache;
	} else {
		// put rather than add in case two players are opened at once
		if (g.get("season") - NUM_SEASON_LEADERS_CACHE <= leadersCache.season) {
			// Add to cache when appropriate
			await idb.cache.seasonLeaders.put(leadersCache);
		} else {
			await idb.league.put("seasonLeaders", leadersCache);
		}
	}
};

const getStatsToFormat = (
	requirements: ReturnType<typeof getLeaderRequirements>,
	playerProfileStats: PlayerStatAttr[],
) => {
	const requirementsStats = getLeaderRequirementsStats(
		requirements,
		playerProfileStats,
	);
	return Array.from(
		new Set([...getPlayerProfileStats(), ...requirementsStats]),
	);
};

const makeLeadersCacheWithMaxima = (
	season: number,
	players: LeaderPlayers,
): LeadersCache => {
	const leadersCache: LeadersCache = {
		season,
		age: max(players, (p) => p.age) as number,
		regularSeason: {},
		playoffs: {},
		combined: {},
		ratings: {},
	};

	// True maxima only. What a team believes about a player is not something to store, it changes with scouting.
	for (const rating of ["ovr", "pot", ...RATINGS] as const) {
		leadersCache.ratings[rating] = max(players, (p) => p.ratings[rating]);
	}

	return leadersCache;
};

const getLeaderSetup = (
	season: number,
	seasonInProgress: boolean,
	currentPhase: Phase,
): LeaderSetup => {
	const requirements = getLeaderRequirements();
	const playerProfileStats = getPlayerProfileStats();
	return {
		season,
		requirements,
		playerProfileStats,
		stats: getStatsToFormat(requirements, playerProfileStats),

		// Can skip playoffs if it hasn't happened yet, and combined would be redundant with regularSeason too
		regularSeasonOnly: seasonInProgress && currentPhase < PHASE.PLAYOFFS,
	};
};

const calculateSeasonLeaders = async (
	season: number,
	seasonInProgress: boolean,
	currentPhase: Phase,
) => {
	const playersRaw = await getPlayersRaw(season, seasonInProgress);
	const setup = getLeaderSetup(season, seasonInProgress, currentPhase);
	const players = await formatPlayersWithStatsByType({ playersRaw, ...setup });

	const leadersCache = makeLeadersCacheWithMaxima(season, players);
	await addStatLeaders({ leadersCache, players, ...setup });
	await saveLeadersCache(leadersCache, seasonInProgress);

	return leadersCache;
};

const pastSeasonsInProgress = new Map<
	number,
	Promise<Awaited<ReturnType<typeof calculateSeasonLeaders>>>
>();

/** @internal test reset of module state */
export const resetSeasonLeaders = () => {
	pastSeasonsInProgress.clear();
};

const findStoredLeaders = async (season: number) => {
	return (
		(await idb.cache.seasonLeaders.get(season)) ??
		(await idb.league.get("seasonLeaders", season))
	);
};

const startPastCalculation = (season: number, currentPhase: Phase) => {
	const promise = calculateSeasonLeaders(season, false, currentPhase).finally(
		() => {
			pastSeasonsInProgress.delete(season);
		},
	);
	pastSeasonsInProgress.set(season, promise);
	return promise;
};

// Wait for calculation for current season (not just seasonInProgress, because we want any final one after the season too).
// Otherwise, don't wait, because it can be slow to calculate for many seasons at once.
const calculatePastSeasonLeaders = (
	season: number,
	currentSeason: number,
	currentPhase: Phase,
) => {
	// If already calculating, just let that one finish
	const promise =
		pastSeasonsInProgress.get(season) ??
		startPastCalculation(season, currentPhase);

	// waitForResult is for a bit of an edge case - after the season, we calculate the final values, so if this is triggered at the same time in multiple tabs then we only need to run it once
	const waitForResult = season === currentSeason;
	return waitForResult ? promise : undefined;
};

const isSeasonInProgress = (
	season: number,
	currentSeason: number,
	currentPhase: Phase,
) =>
	season > currentSeason ||
	(season === currentSeason && currentPhase <= PHASE.PLAYOFFS);

const getFinishedSeasonLeaders = async (
	season: number,
	currentSeason: number,
	currentPhase: Phase,
) => {
	const leadersCache = await findStoredLeaders(season);
	if (leadersCache) {
		return leadersCache;
	}

	// Ignore any partial data from historical seasons before this league existed, unless it's already cached (like from initializing real players league)
	if (season < g.get("startingSeason")) {
		return;
	}

	return calculatePastSeasonLeaders(season, currentSeason, currentPhase);
};

const getSeasonLeaders = async (season: number) => {
	const currentSeason = g.get("season");
	const currentPhase = actualPhase();
	if (!isSeasonInProgress(season, currentSeason, currentPhase)) {
		return getFinishedSeasonLeaders(season, currentSeason, currentPhase);
	}

	// This is fast, so just await and don't worry about pastSeasonsInProgress
	return (
		local.seasonLeaders ??
		(await calculateSeasonLeaders(season, true, currentPhase))
	);
};

export default getSeasonLeaders;
