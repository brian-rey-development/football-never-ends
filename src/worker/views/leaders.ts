import type { PlayerInjury } from "@fne/football";
import { idb } from "../db/idb.ts";
import { getActiveSeasonSelector } from "../db/merged/players.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import type { Player } from "../../common/types/player.ts";
import { defineView } from "../util/defineView.ts";
import { range } from "../../common/utils.ts";
import addFirstNameShort from "../util/addFirstNameShort.ts";
import {
	extraStats,
	processPlayersHallOfFame,
} from "../util/processPlayersHallOfFame.ts";
import type { RouteParams } from "@fne/contract";
import { validateSeason } from "../util/processInputs.ts";
import { validateSeasonType } from "../util/processInputs.ts";
import { validateStatType } from "../util/processInputs.ts";
import { loadAbbrevs } from "../core/player/format/index.ts";
import { createFormatter } from "../core/player/format/index.ts";
import {
	GamesPlayedCache,
	getCategoriesAndStats,
	getCategoryRequirementFactors,
	playerMeetsCategoryRequirements,
} from "../core/season/leaderCategories.ts";

const processInputs = (params: RouteParams<"leaders">) => {
	let season: "career" | "all" | number;
	if (params.season === "career" || params.season === "all") {
		season = params.season;
	} else {
		season = validateSeason(params.season);
	}

	return {
		season,
		playoffs: validateSeasonType(params.playoffs),
		statType: validateStatType(params.statType),
	};
};

// cb runs inside an IndexedDB transaction, so it must be synchronous
export const iterateAllPlayersWithStats = async (
	season: number | "all" | "career",
	cb: (p: Player, season: number | "career") => void,
) => {
	await idb.merged.players.forEach(
		typeof season === "number" ? getActiveSeasonSelector(season) : undefined,
		(p) => {
			if (season === "all") {
				const seasons = new Set(p.stats.map((row) => row.season));
				for (const season of seasons) {
					cb(p, season);
				}
			} else if (season === "career") {
				// No need to look at career stats of player with no stats
				if (p.stats.length > 0) {
					cb(p, season);
				}
			} else if (p.stats.some((row) => row.season === season)) {
				cb(p, season);
			}
		},
	);
};

export type Leader = {
	abbrev: string;
	hof: boolean;
	injury: PlayerInjury | undefined;
	jerseyNumber: string | undefined;
	key: number | string;
	firstName: string;
	firstNameShort?: string;
	lastName: string;
	pid: number;
	pos: string;
	retiredYear: number;
	season: number | undefined;
	stat: number;
	skills: string[] | undefined;
	tid: number;
	userTeam: boolean;
	watch: number;
};

export const leadersAddFirstNameShort = <
	LocalLeader extends {
		firstName: string;
		lastName: string;
	},
	T extends {
		leaders: LocalLeader[];
	},
>(
	rows: T[],
) =>
	rows.map((row) => ({
		...row,
		leaders: addFirstNameShort(row.leaders),
	}));

const NUM_LEADERS = 10;

export default defineView({
	id: "leaders",
	processInputs,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		if (
			updateEvents.has("firstRun") ||
			(inputs.season === g.get("season") && updateEvents.has("gameSim")) ||
			inputs.season !== prevInputs?.season ||
			inputs.playoffs !== prevInputs?.playoffs ||
			inputs.statType !== prevInputs?.statType
		) {
			const { categories, stats } = getCategoriesAndStats();

			const outputCategories = categories.map((category) => ({
				titleOverride: category.titleOverride,
				stat: category.stat,
				leaders: [] as Leader[],
			}));

			// Load all gameslayedCache seasons ahead of time, so we don't make IndexedDB transaction auto commit if doing this dynamically in iterateAllPlayers
			const gamesPlayedCache = new GamesPlayedCache();
			const requirementFactors = getCategoryRequirementFactors();
			let seasons: number[];
			if (inputs.season === "career") {
				// Nothing to cache
				seasons = [];
			} else if (inputs.season === "all") {
				seasons = range(g.get("startingSeason"), g.get("season") + 1);
			} else {
				seasons = [inputs.season];
			}

			if (inputs.playoffs === "combined") {
				await gamesPlayedCache.loadSeasons(seasons, false);
				await gamesPlayedCache.loadSeasons(seasons, true);
			} else {
				await gamesPlayedCache.loadSeasons(
					seasons,
					inputs.playoffs === "playoffs",
				);
			}

			const attrs = [
				"pid",
				"firstName",
				"lastName",
				"injury",
				"watch",
				"jerseyNumber",
				"hof",
				"retiredYear",
			] as const;
			const allStats = ["abbrev", "tid", ...stats, ...extraStats] as const;

			const careerFormatOptions = {
				attrs,
				// season and ovr only needed for bestPos
				ratings: ["season", "ovr", "pos"],
				stats: allStats,
				seasonType: inputs.playoffs,
				mergeStats: "totOnly",
			} as const;

			// Load abbrevs ahead of time, so there is no database access while iterating over players, which would make the IndexedDB transaction auto commit. For a single season, only load abbrevs for that season. Otherwise, the career options (with no season) load abbrevs for every season, which are shared by the career formatter and all the single season formatters.
			const abbrevs = await loadAbbrevs(
				typeof inputs.season === "number"
					? { ...careerFormatOptions, season: inputs.season }
					: careerFormatOptions,
			);

			const formatCareer = createFormatter(careerFormatOptions, abbrevs);

			const createSeasonFormatter = (season: number) =>
				createFormatter(
					{
						attrs,
						ratings: ["skills", "pos"],
						stats: allStats,
						season,
						seasonType: inputs.playoffs,
						mergeStats: "totOnly",
					},
					abbrevs,
				);
			const seasonFormatters = new Map<
				number,
				ReturnType<typeof createSeasonFormatter>
			>();

			// Returns the player, the stats row to use, and some values that differ between career and single season
			const getPlayerInfo = (pRaw: Player, season: number | "career") => {
				if (season === "career") {
					const p = formatCareer(pRaw);
					if (!p) {
						return;
					}

					const playerStats =
						inputs.playoffs === "playoffs"
							? p.careerStatsPlayoffs
							: inputs.playoffs === "combined"
								? p.careerStatsCombined
								: p.careerStats;
					if (!playerStats) {
						return;
					}

					return {
						p,
						playerStats,
						skills: undefined,
						// Shitty handling of career totals, only computed if needed because it's slow
						getTeamAndPos: () => {
							const { bestPos, legacyTid } = processPlayersHallOfFame([p])[0]!;
							if (legacyTid >= 0) {
								return {
									abbrev: helpers.getAbbrev(legacyTid),
									pos: bestPos,
									tid: legacyTid,
								};
							}
							return {
								abbrev: playerStats.abbrev,
								pos: bestPos,
								tid: playerStats.tid,
							};
						},
					};
				}

				const formatSeason = seasonFormatters.getOrInsertComputed(
					season,
					createSeasonFormatter,
				);
				const p = formatSeason(pRaw);
				if (!p) {
					return;
				}

				return {
					p,
					playerStats: p.stats,
					skills: p.ratings.skills,
					getTeamAndPos: () => ({
						abbrev: p.stats.abbrev,
						pos: p.ratings.pos,
						tid: p.stats.tid,
					}),
				};
			};

			await iterateAllPlayersWithStats(inputs.season, (pRaw, season) => {
				const info = getPlayerInfo(pRaw, season);
				if (!info) {
					return;
				}
				const { p, playerStats, skills, getTeamAndPos } = info;

				for (const [cat, outputCat] of Iterator.zip(
					[categories, outputCategories],
					{ mode: "strict" },
				)) {
					const value = playerStats[cat.stat];
					if (typeof value !== "number") {
						// value should only be undefined in historical data before certain stats were tracked. Leader categories are all numeric stats
						continue;
					}
					const lastValue = outputCat.leaders.at(-1)?.stat;
					if (
						lastValue !== undefined &&
						outputCat.leaders.length >= NUM_LEADERS &&
						((cat.sortAscending && value > lastValue) ||
							(!cat.sortAscending && value < lastValue))
					) {
						// Value is not good enough for the top 10
						continue;
					}

					const pass = playerMeetsCategoryRequirements({
						career: season === "career",
						cat,
						gamesPlayedCache,
						requirementFactors,
						p,
						playerStats,
						seasonType: inputs.playoffs,
						season: season === "career" ? g.get("season") : season,
						statType: inputs.statType,
					});

					if (pass) {
						// Players can appear multiple times if looking at all seasons
						const key = inputs.season === "all" ? `${p.pid}|${season}` : p.pid;

						const { abbrev, pos, tid } = getTeamAndPos();

						const userTid =
							season !== "career" ? g.get("userTid", season) : g.get("userTid");

						const leader = {
							abbrev,
							hof: p.hof,
							injury: p.injury,
							jerseyNumber: p.jerseyNumber,
							key,
							firstName: p.firstName,
							lastName: p.lastName,
							pid: p.pid,
							pos,
							retiredYear: p.retiredYear,
							season:
								inputs.season === "all" && season !== "career"
									? season
									: undefined,
							stat: value,
							skills,
							tid,
							userTeam: userTid === tid,
							watch: p.watch,
						};

						outputCat.leaders = outputCat.leaders.slice(0, NUM_LEADERS - 1);
						outputCat.leaders.push(leader);
						if (cat.sortAscending) {
							outputCat.leaders.sort((a, b) => a.stat - b.stat);
						} else {
							outputCat.leaders.sort((a, b) => b.stat - a.stat);
						}
					}
				}
			});

			const highlightActiveAndHOF =
				inputs.season === "career" ||
				inputs.season === "all" ||
				inputs.season < g.get("season");

			return {
				categories: leadersAddFirstNameShort(outputCategories),
				highlightActiveAndHOF,
				playoffs: inputs.playoffs,
				season: inputs.season,
				statType: inputs.statType,
			};
		}
	},
});
