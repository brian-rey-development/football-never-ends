import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import local from "../util/local.ts";
import updatePlayMenu from "../util/updatePlayMenu.ts";
import type {
	Award,
	AwardInfoIndividual,
	AwardInfoTeam,
	AwardPlayer,
} from "../../common/types/awards.ts";
import { defineView } from "../util/defineView.ts";
import { processPlayersHallOfFame } from "../util/processPlayersHallOfFame.ts";
import { groupByUnique } from "../../common/utils.ts";
import { last } from "@fne/kernel";
import { showStatsByType } from "../../common/awards.ts";
import { formatAwardNamePrefix } from "../core/awards/prefixes.ts";
import { PlayersCache } from "../db/PlayersCache.ts";
import type { RouteParams } from "@fne/contract";
import { getSeasonState, validateSeason } from "../util/processInputs.ts";
import { isCurrentSeasonComplete } from "../../common/seasons.ts";
import { format } from "../core/player/format/index.ts";
import { formatAll } from "../core/player/format/index.ts";
import { getFormattedAll } from "../core/team/getFormatted.ts";

const processInputs = (params: RouteParams<"history">) => {
	let season = validateSeason(params.season);

	// If playoffs aren't over, season awards haven't been set, so view last season by default
	if (
		season === g.get("season") &&
		!isCurrentSeasonComplete(getSeasonState())
	) {
		season -= 1;
	}

	return {
		season,
	};
};

// The finals decide the runner-up and the score of the last game. Seasons with the series data missing fall back to the team that won one round fewer than the champion
type Ranked = { seasonAttrs: { playoffRoundsWon: number } };

const finalsOf = async <Team extends Ranked>(
	season: number,
	teams: Team[],
	teamsByTid: Record<number, Team | undefined>,
) => {
	const playoffSeries = await idb.merged.playoffSeries.get(season);
	const final = playoffSeries?.series.at(-1)?.[0];
	if (!final?.away) {
		return { runnerUp: oneRoundShort(season, teams), score: undefined };
	}
	const [champ, runnerUp] =
		final.home.won > final.away.won
			? [final.home, final.away]
			: [final.away, final.home];
	const score = await finalScore(final.gids?.at(-1), champ.tid);
	return { runnerUp: teamsByTid[runnerUp.tid], score };
};

const oneRoundShort = <Team extends Ranked>(season: number, teams: Team[]) => {
	const rounds = g.get("numGamesPlayoffSeries", season).length;
	return teams.find((t) => t.seasonAttrs.playoffRoundsWon === rounds - 1);
};

// The last game of the finals, scored from the champion's side
const finalScore = async (gid: number | undefined, champTid: number) => {
	const [game] =
		gid === undefined ? [] : await idb.merged.games.getAll({ gids: [gid] });
	if (!game) {
		return undefined;
	}
	const champWon = game.won.tid === champTid;
	return {
		champ: champWon ? game.won.pts : game.lost.pts,
		runnerUp: champWon ? game.lost.pts : game.won.pts,
	};
};

const viewedSeasonSummary = async () => {
	local.unviewedSeasonSummary = false;
	await updatePlayMenu();
};

export default defineView({
	id: "history",
	processInputs,
	load: async ({ inputs: { season }, updateEvents, prevInputs }) => {
		if (local.unviewedSeasonSummary) {
			viewedSeasonSummary();
		}

		if (updateEvents.has("firstRun") || prevInputs?.season !== season) {
			const awards = await idb.merged.awards.get(season);

			if (!awards) {
				viewedSeasonSummary(); // Should never happen, but just in case

				// https://stackoverflow.com/a/59923262/786644
				const returnValue = {
					invalidSeason: true as const,
					season,
				};
				return returnValue;
			}

			const teams = await getFormattedAll({
				attrs: ["tid"],
				seasonAttrs: [
					"playoffRoundsWon",
					"abbrev",
					"region",
					"name",
					"won",
					"lost",
					"tied",
					"otl",
				],
				season,
			});
			const teamsByTid = groupByUnique(teams, "tid");

			const augmentTeams = (bestRecords: Record<number, number>) => {
				const map = new Map<number, (typeof teamsByTid)[number]>();
				for (const [cidDidString, tid] of Object.entries(bestRecords)) {
					const t = teamsByTid[tid];
					if (t) {
						const cidDid = Number.parseInt(cidDidString);
						map.set(cidDid, t);
					}
				}

				return map;
			};

			const playersCache = new PlayersCache();

			const augmentPlayer = async ({
				pid,
				pos,
				season,
				showStats,
				statOverrides,
				statRange,
				tid,
			}: {
				pid: number;
				pos?: string;
				season: number;
				showStats: AwardInfoIndividual["showStats"];
				statOverrides?: AwardPlayer["statOverrides"];
				statRange: Award["statRange"];
				tid: number;
			}) => {
				const stats = showStatsByType[showStats];
				if (!stats) {
					throw new Error("Invalid showStats");
				}

				const allStats = [...stats];

				const p = await playersCache.get(pid);
				if (!p) {
					return;
				}
				const p2 = await format(p, {
					attrs: ["name"],
					stats: allStats,
					season,
					seasonType:
						statRange === undefined
							? "regularSeason"
							: statRange === "combined"
								? "combined"
								: "playoffs",
					mergeStats: "totOnly",
					showNoStats: true,
				});
				if (!p2) {
					return;
				}

				// Manually add pos, since ratings could have been deleted or something
				const ratingsPos =
					p.ratings.findLast((row) => row.season === season)?.pos ??
					last(p.ratings).pos;

				// Could have asked for "abbrev" in player.formatAll, but we already have the teams in memory...
				const t = teamsByTid[tid];

				return {
					pid,
					name: p2.name,
					pos: pos ?? ratingsPos,
					statOverrides,
					stats: {
						...p2.stats,
						tid,
						abbrev: t?.seasonAttrs.abbrev ?? "???",
					},
				};
			};

			const individualAwards: (Omit<AwardInfoIndividual, "winner"> & {
				winner: Awaited<ReturnType<typeof augmentPlayer>>;
			})[] = [];
			const individualAwardsPlayoffs: typeof individualAwards = [];
			const teamAwards: (Omit<AwardInfoTeam, "winner"> & {
				winner: (
					| Awaited<ReturnType<typeof augmentPlayer>>
					| { pos?: string }
				)[][];
			})[] = [];

			for (const award of awards.awards) {
				const numTeams = award.numTeams;
				if (numTeams === undefined) {
					const winner =
						award.winner[0]?.pid === undefined
							? undefined
							: await augmentPlayer({
									...award.winner[0],
									season: awards.season,
									showStats: award.showStats,
									statRange: award.statRange,
								});

					const augmented = {
						...award,
						numTeams,
						name: formatAwardNamePrefix(award, awards.season),
						winner,
					};

					if (
						award.statRange === "playoffs" ||
						typeof award.statRange === "number"
					) {
						individualAwardsPlayoffs.push(augmented);
					} else {
						individualAwards.push(augmented);
					}
				} else {
					const winner: (typeof teamAwards)[number]["winner"] = [];
					for (const team of award.winner) {
						const augmentedTeam: (typeof winner)[number] = [];
						for (const pTemp of team) {
							const p =
								pTemp.pid === undefined
									? pTemp
									: await augmentPlayer({
											...pTemp,
											season: awards.season,
											showStats: award.showStats,
											statRange: award.statRange,
										});
							augmentedTeam.push(p);
						}
						winner.push(augmentedTeam);
					}

					const augmented = {
						...award,
						numTeams,
						name: formatAwardNamePrefix(award, awards.season),
						winner,
					};

					teamAwards.push(augmented);
				}
			}

			const awardsAugmented = {
				season: awards.season,
				bestRecordConfs: augmentTeams(awards.bestRecordConfs),
				individualAwards,
				individualAwardsPlayoffs,
				teamAwards,
			};

			const retiredPlayersAll = await idb.merged.players.getAll({
				retiredYear: season,
			});
			const retiredStat = "av" as const;
			const retiredPlayers = processPlayersHallOfFame(
				await formatAll(retiredPlayersAll, {
					attrs: ["pid", "name", "born", "hof"],
					ratings: ["pos", "season"],
					stats: ["season", "tid", "abbrev", retiredStat],
					showNoStats: true,
				}),
			).map((p) => {
				const lastStats = p.stats.at(-1);

				return {
					pid: p.pid,
					name: p.name,
					age: season - p.born.year,
					hof: p.hof,
					pos: p.bestPos,
					t:
						lastStats?.season === season
							? {
									tid: lastStats.tid,
									abbrev: lastStats.abbrev,
								}
							: undefined,
					stat: p.careerStats[retiredStat],
				};
			});
			retiredPlayers.sort((a, b) => (b.stat ?? 0) - (a.stat ?? 0));

			// Get champs
			const champ = teams.find(
				(t) =>
					t.seasonAttrs.playoffRoundsWon ===
					g.get("numGamesPlayoffSeries", season).length,
			);

			const finals = champ
				? await finalsOf(season, teams, teamsByTid)
				: undefined;

			return {
				awards: awardsAugmented,
				champ,
				finalsScore: finals?.score,
				runnerUp: finals?.runnerUp,
				confs: g.get("confs", season),
				invalidSeason: false as const,
				retiredPlayers,
				retiredStat,
				season,
			};
		}
	},
});
