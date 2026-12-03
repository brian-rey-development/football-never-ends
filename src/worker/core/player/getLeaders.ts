import { PHASE } from "../../../common/constants.ts";
import { RATINGS } from "@fne/football";
import type { Player } from "../../../common/types/player.ts";
import g from "../../util/g.ts";
import { isFuzzDisabled } from "../scouting/estimate/fuzz.ts";
import { getPlayerProfileStats } from "./profileStats.ts";
import getSeasonLeaders, {
	splitRegularSeasonPlayoffsCombined,
} from "../season/getSeasonLeaders.ts";
import { format } from "./format/index.ts";
import playerStatsFn from "./stats.ts";

type SeasonLeader = {
	attrs: Set<string>;
	regularSeason: Set<string>;
	playoffs: Set<string>;
	combined: Set<string>;
	ratings: Set<string>;
};

type FormattedPlayer = NonNullable<Awaited<ReturnType<typeof format>>>;
type LeadersCache = NonNullable<Awaited<ReturnType<typeof getSeasonLeaders>>>;
type StatsByType = ReturnType<
	typeof splitRegularSeasonPlayoffsCombined<FormattedPlayer["stats"][number]>
>;
type LeaderRatings = readonly ["ovr", "pot", ...typeof RATINGS];
type LeaderStats = ReturnType<typeof getPlayerProfileStats>;

const emptySeasonLeader = (): SeasonLeader => ({
	attrs: new Set<string>(),
	regularSeason: new Set<string>(),
	playoffs: new Set<string>(),
	combined: new Set<string>(),
	ratings: new Set<string>(),
});

const STAT_TYPES = ["regularSeason", "playoffs", "combined"] as const;

const addRatingLeaders = (
	leader: SeasonLeader,
	p: FormattedPlayer,
	leadersCache: LeadersCache,
	ratings: LeaderRatings,
) => {
	// A rating leader is only visible when the user's view is the truth, otherwise the badge would give away who really is best
	const ratingsCache = isFuzzDisabled() ? leadersCache.ratings : undefined;
	if (!ratingsCache) {
		return;
	}

	for (const rating of ratings) {
		if (p.ratings[rating] === ratingsCache[rating]) {
			leader.ratings.add(rating);
		}
	}
};

// For stats where the max is kept as a list, only the first counts
const leaderStatValue = (value: unknown, stat: string) =>
	playerStatsFn.max.includes(stat) && Array.isArray(value) ? value[0] : value;

const addStatLeaders = (
	leader: SeasonLeader,
	statsByType: StatsByType,
	leadersCache: LeadersCache,
	stats: LeaderStats,
) => {
	for (const type of STAT_TYPES) {
		const leadersCacheType = leadersCache[type];
		const playerStats = statsByType[type];
		if (!leadersCacheType || !playerStats) {
			continue;
		}

		for (const stat of stats) {
			if (leaderStatValue(playerStats[stat], stat) === leadersCacheType[stat]) {
				leader[type].add(stat);
			}
		}
	}
};

type LeaderQuery = {
	season: number;
	ratings: LeaderRatings;
	stats: LeaderStats;
	regularSeasonOnly: boolean;
};

const formatForLeaders = (pRaw: Player, query: LeaderQuery) =>
	format(pRaw, {
		attrs: ["age"],
		// pos is for getLeaderRequirements
		ratings: ["pos", ...query.ratings],
		// tid is for GamesPlayedCache lookup
		stats: ["tid", ...query.stats],
		season: query.season,
		mergeStats: "totOnly",
		fuzz: true,
		seasonType: query.regularSeasonOnly
			? ["regularSeason"]
			: ["regularSeason", "playoffs", "combined"],
	});

// Oldest player must have been on a team this season
const hasAgeBadge = (
	p: FormattedPlayer,
	statsByType: StatsByType,
	leadersCache: LeadersCache,
) =>
	(statsByType.regularSeason || statsByType.playoffs) &&
	p.age === leadersCache.age;

// For the combined badges: until the playoffs start, seasonLeaders is not calculated for combined stats, and combined and regular season leaders are the same
const collectBadges = (
	p: FormattedPlayer,
	leadersCache: LeadersCache,
	query: LeaderQuery,
) => {
	const statsByType = splitRegularSeasonPlayoffsCombined(p.stats);
	const leader = emptySeasonLeader();
	if (hasAgeBadge(p, statsByType, leadersCache)) {
		leader.attrs.add("age");
	}

	addRatingLeaders(leader, p, leadersCache, query.ratings);
	addStatLeaders(leader, statsByType, leadersCache, query.stats);
	if (query.regularSeasonOnly) {
		leader.combined = leader.regularSeason;
	}
	return leader;
};

const getSeasonLeaderBadges = async (
	pRaw: Player,
	season: number,
	ratings: LeaderRatings,
	stats: LeaderStats,
): Promise<SeasonLeader | undefined> => {
	const regularSeasonOnly =
		season === g.get("season") && g.get("phase") < PHASE.PLAYOFFS;
	const query = { season, ratings, stats, regularSeasonOnly };

	// Undefined could be a season where player is a draft prospect or free agent
	const p = await formatForLeaders(pRaw, query);
	const leadersCache = p ? await getSeasonLeaders(season) : undefined;
	return p && leadersCache ? collectBadges(p, leadersCache, query) : undefined;
};

// Return the attrs/ratings/stats this player is the leader in, by season
const getLeaders = async (pRaw: Player) => {
	const seasons = new Set<number>();
	for (const row of [...pRaw.stats, ...pRaw.ratings]) {
		seasons.add(row.season);
	}

	const stats = getPlayerProfileStats();
	const ratings = ["ovr", "pot", ...RATINGS] as const;

	const leaders: Record<string, SeasonLeader> = {};
	for (const season of seasons) {
		const leader = await getSeasonLeaderBadges(pRaw, season, ratings, stats);
		if (leader) {
			leaders[season] = leader;
		}
	}

	return leaders;
};

export default getLeaders;
