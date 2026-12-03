import type { Player } from "../../../../common/types/player.ts";
import type {
	PlayerFiltered,
	PlayerFormatOptions,
} from "../../../../common/types/playerFormat.ts";
import type { TeamSeason } from "../../../../common/types/team.ts";
import g from "../../../util/g.ts";
import { loadScoutingLevels } from "../../scouting/estimate/levels.ts";
import { AbbrevsCache } from "./abbrevsCache.ts";
import { getAbbrevsNeeded, normalizeOptions } from "./options.ts";
import { processPlayer } from "./processPlayer.ts";
import { getLatestTransaction } from "./transactions.ts";
import type { PlayerFormatOptionsRequired } from "./types.ts";

export { getSalariesTotal } from "./salary.ts";
export { weightByMinutes } from "./statsSum.ts";

type AbbrevsNeeded = ReturnType<typeof getAbbrevsNeeded>;
type OptionsFor<Options extends PlayerFormatOptions> = Options &
	Record<Exclude<keyof Options, keyof PlayerFormatOptions>, never>;

const loadScoutingLevelsIfFuzzy = async (
	options: PlayerFormatOptionsRequired,
) => {
	if (options.fuzz) {
		await loadScoutingLevels([options.perspectiveTid ?? g.get("userTid")]);
	}
};

const addPaymentAbbrevs = (cache: AbbrevsCache, p: Player) => {
	for (const contract of p.contracts) {
		for (const payment of contract.payments) {
			if (payment.tid >= 0) {
				cache.add(payment.season, payment.tid);
			}
		}
	}
};

const addTransactionAbbrev = (
	cache: AbbrevsCache,
	p: Player,
	{ season, tid }: PlayerFormatOptionsRequired,
) => {
	const transaction = getLatestTransaction(p.transactions, season, tid);
	if (
		transaction &&
		(transaction.type === "trade" || transaction.type === "sisyphus")
	) {
		cache.add(transaction.season, transaction.fromTid);
	}
};

const addStatsAbbrevs = (
	cache: AbbrevsCache,
	p: Player,
	{ season, seasonRange }: PlayerFormatOptionsRequired,
) => {
	for (const row of p.stats) {
		if (
			(season === undefined || season === row.season) &&
			(seasonRange === undefined ||
				(row.season >= seasonRange[0] && row.season <= seasonRange[1]))
		) {
			cache.add(row.season, row.tid);
		}
	}
};

const addAbbrevsNeeded = (
	cache: AbbrevsCache,
	p: Player,
	needed: AbbrevsNeeded,
	options: PlayerFormatOptionsRequired,
) => {
	if (needed.salaries) {
		addPaymentAbbrevs(cache, p);
	}
	if (needed.draftAbbrev) {
		cache.add(p.draft.year, p.draft.tid);
	}
	if (needed.latestTransaction) {
		addTransactionAbbrev(cache, p, options);
	}
	if (needed.stats) {
		addStatsAbbrevs(cache, p, options);
	}
};

// Preload any abbrevs we need for past seasons, so we don't need to make all functions async and do it on demand
const preloadAbbrevs = async (
	players: Player[],
	options: PlayerFormatOptionsRequired,
) => {
	const needed = getAbbrevsNeeded(options);
	if (!needed.any) {
		return;
	}

	const abbrevsCache = new AbbrevsCache();
	for (const p of players) {
		addAbbrevsNeeded(abbrevsCache, p, needed, options);
	}
	await abbrevsCache.load();
	return abbrevsCache;
};

/**
 * Retrieve a filtered copy of a player object, or an array of filtered player objects.
 *
 * This can be used to retrieve information about a certain season, compute average statistics from the raw data, etc.
 *
 * For a player object (p), create an object suitible for output based on the appropriate options, most notably a options.season and options.tid to find rows in of stats and ratings, and options.attributes, options.stats, and options.ratings to extract teh desired information. In the output, the attributes keys will be in the root of the object. There will also be stats and ratings properties containing filtered stats and ratings objects.
 *
 * If options.season is undefined, then the stats and ratings objects will contain lists of objects for each season and options.tid is ignored. Then, there will also be a careerStats property in the output object containing an object with career averages.
 *
 * There are several more options (all described below) which can make things pretty complicated, but most of the time, they are not needed.
 *
 * @memberOf core.player
 * @param {Object|Array.<Object>} players Player object or array of player objects to be filtered.
 * @param {Object} options Options, as described below.
 * @param {number=} options.season Season to retrieve stats/ratings for. If undefined, return stats/ratings for all seasons in a list as well as career totals in player.careerStats.
 * @param {number=} options.tid Team ID to retrieve stats for. This is useful in the case where a player played for multiple teams in a season. Eventually, there should be some way to specify whether the stats for multiple teams in a single season should be merged together or not. For now, if this is undefined, it just picks the first entry, which is clearly wrong.
 * @param {Array.<string>=} options.attrs List of player attributes to include in output.
 * @param {Array.<string>=} options.ratings List of player ratings to include in output.
 * @param {Array.<string>=} options.stats List of player stats to include in output.
 * @param {boolean=} options.playoffs Boolean representing whether to return playoff stats or not; default is false.
 * @param {boolean=} options.regularSeason Boolean representing whether to return regular season stats or not; default is true.
 * @param {boolean=} options.showNoStats When true, players are returned with zeroed stats objects even if they have accumulated no stats for a team (such as  players who were just traded for, free agents, etc.); this applies only for regular season stats. To show draft prospects, options.showRookies is needed. Default is false, but if options.stats is empty, this is always true.
 * @param {boolean=} options.showRookies If true (default false), then future draft prospects and rookies drafted in the current season (g.get("season")) are shown if that season is requested. This is mainly so, after the draft, rookies can show up in the roster, player ratings view, etc; and also so prospects can be shown in the watch list. After the next season starts, then they will no longer show up in a request for that season since they didn't actually play that season.
 * @param {boolean=} options.showRetired If true (default false), then players with no ratings for the current season are still returned, with either 0 for every rating and a blank array for skills (retired players) or future ratings (draft prospects). This is currently only used for the watch list, so retired players (and future draft prospects!) can still be watched.
 * @param {boolean=} options.fuzz When true (default false), any returned ratings are the user's estimate of the truth, derived from scouting knowledge (default: false); any user-facing rating should use true, any non-user-facing rating should use false.
 * @param {boolean=} options.oldStats When true (default false), stats from the previous season are displayed if there are no stats for the current season. This is currently only used for the free agents list, so it will either display stats from this season if they exist, or last season if they don't.
 * @return {Object|Array.<Object>} Filtered player object or array of filtered player objects, depending on the first argument.
 */
export const formatAll = async <Options extends PlayerFormatOptions>(
	players: Player[],
	optionsInput: OptionsFor<Options>,
): Promise<PlayerFiltered<Options>[]> => {
	const options = normalizeOptions(optionsInput);
	await loadScoutingLevelsIfFuzzy(options);
	const abbrevsCache = await preloadAbbrevs(players, options);

	return players
		.map((p) => processPlayer(p, options, abbrevsCache))
		.filter((p) => p !== undefined) as PlayerFiltered<Options>[];
};

// Loads the abbrevs that formatting with these options might need, for createFormatter. Since the players are not known ahead of time, this loads abbrevs for every team season (or every team in options.season, if that's the only season abbrevs are needed for), rather than just the ones for specific players.
export const loadAbbrevs = async (optionsInput: PlayerFormatOptions) => {
	const options = normalizeOptions(optionsInput);
	await loadScoutingLevelsIfFuzzy(options);

	const needed = getAbbrevsNeeded(options);
	if (!needed.any) {
		return;
	}

	// Draft, latest transaction, and salaries abbrevs can be from any season
	const onlyOneSeason =
		!needed.draftAbbrev && !needed.latestTransaction && !needed.salaries;

	const abbrevsCache = new AbbrevsCache();
	await abbrevsCache.loadAll(onlyOneSeason ? options.season : undefined);
	return abbrevsCache;
};

// Like loadAbbrevs, but using team seasons that were already read, for when those are the only team seasons formatting will need abbrevs for. Abbrevs for any other team season fall back to the team's current abbrev.
export const abbrevsFromTeamSeasons = (
	teamSeasons: Pick<TeamSeason, "abbrev" | "season" | "tid">[],
) => {
	const abbrevsCache = new AbbrevsCache();
	abbrevsCache.loadFromRows(teamSeasons);
	return abbrevsCache;
};

// Like formatAll, but rather than formatting an array of players, this returns a synchronous function that formats one player. That can be used in the map function of idb.merged getAll, so all the full player objects are never held in memory at once. abbrevsCache comes from loadAbbrevs, and it can be shared between formatters (like for different seasons) if it was loaded with options that need abbrevs for every season these formatters will use.
export const createFormatter = <Options extends PlayerFormatOptions>(
	optionsInput: OptionsFor<Options>,
	abbrevsCache: AbbrevsCache | undefined,
) => {
	const options = normalizeOptions(optionsInput);

	return (p: Player): PlayerFiltered<Options> | undefined =>
		processPlayer(p, options, abbrevsCache) as
			| PlayerFiltered<Options>
			| undefined;
};

// Like formatAll, but for a single player. Returns undefined if the player is filtered out by the options.
export const format = async <Options extends PlayerFormatOptions>(
	p: Player,
	options: OptionsFor<Options>,
) => {
	const result = await formatAll<Options>([p], options);
	return result[0];
};
