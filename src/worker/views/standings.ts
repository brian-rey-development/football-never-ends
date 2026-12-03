import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import type { ByConf } from "../../common/types/playoffs.ts";
import { defineView } from "../util/defineView.ts";
import {
	ORDER_TEAMS_SEASON_ATTRS,
	ORDER_TEAMS_STATS,
	getTiebreakers,
	orderTeams,
} from "../util/orderTeams.ts";
import type { RouteParams } from "@fne/contract";
import { validateSeason } from "../util/processInputs.ts";
import { idb } from "../db/idb.ts";
import type { Outcome } from "@fne/football";
import { getNumPlayoffByes } from "../core/season/getNumPlayoffByes.ts";
import getNumPlayoffTeams from "../core/season/getNumPlayoffTeams.ts";
import { getPlayoffsByConf } from "../core/season/getPlayoffsByConf.ts";
import hasTies from "../core/season/hasTies.ts";
import { getFormattedAll } from "../core/team/getFormatted.ts";

const processInputs = (params: RouteParams<"standings">) => {
	let type: "conf" | "div" | "league" =
		g.get("numGamesPlayoffSeries").length === 0 ? "league" : "div";
	if (
		params.type === "conf" ||
		params.type === "div" ||
		params.type === "league"
	) {
		type = params.type;
	}

	return {
		season: validateSeason(params.season),
		type,
	};
};

const RESULT_OUTCOME = { 1: "W", 0: "L", "-1": "T", OTL: "L" } as const;

// A team season keeps recent results newest first, the form strip reads oldest first
const recentResults = async (season: number) => {
	const teamSeasons = await idb.merged.teamSeasons.getAll({ season });
	return new Map(
		teamSeasons.map((ts): [number, Outcome[]] => [
			ts.tid,
			ts.lastTen.map((x) => RESULT_OUTCOME[x]).toReversed(),
		]),
	);
};

export const getMaxPlayoffSeed = async (
	playoffSeason: number,
	playoffsByConf: ByConf,
) => {
	const { numPlayoffTeams, numPlayInTeams } =
		await getNumPlayoffTeams(playoffSeason);
	const numTotalPlayoffs = numPlayoffTeams + numPlayInTeams;

	const maxPlayoffSeed =
		playoffsByConf !== false
			? numTotalPlayoffs / playoffsByConf
			: numTotalPlayoffs;
	const maxPlayoffSeedNoPlayIn =
		maxPlayoffSeed -
		2 *
			(playoffsByConf !== false
				? numPlayInTeams / playoffsByConf
				: numPlayInTeams);

	return {
		maxPlayoffSeed,
		maxPlayoffSeedNoPlayIn,
	};
};

export default defineView({
	id: "standings",
	processInputs,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		if (
			updateEvents.has("firstRun") ||
			(inputs.season === g.get("season") && updateEvents.has("gameSim")) ||
			inputs.season !== prevInputs?.season ||
			inputs.type !== prevInputs?.type
		) {
			const confs = g.get("confs", inputs.season);
			const divs = g.get("divs", inputs.season);

			const playoffsByConf = await getPlayoffsByConf(inputs.season);
			const numPlayoffByes = getNumPlayoffByes({
				numPlayoffByes: g.get("numPlayoffByes", inputs.season),
				byConf: playoffsByConf,
			});

			const { maxPlayoffSeed, maxPlayoffSeedNoPlayIn } =
				await getMaxPlayoffSeed(inputs.season, playoffsByConf);

			const pointsFormula = g.get("pointsFormula", inputs.season);
			const usePts = pointsFormula !== "";

			const recent = await recentResults(inputs.season);
			const teams = (
				await getFormattedAll({
					attrs: ["tid"],
					seasonAttrs: [
						...ORDER_TEAMS_SEASON_ATTRS,
						"ptsPct",
						"wonHome",
						"lostHome",
						"tiedHome",
						"otlHome",
						"wonAway",
						"lostAway",
						"tiedAway",
						"otlAway",
						"lastTen",
						"streak",
						"abbrev",
						"region",
						"name",
						"clinchedPlayoffs",
						"imgURL",
						"imgURLSmall",
					],
					stats: ORDER_TEAMS_STATS,
					season: inputs.season,
					showNoStats: true,
				})
			).map((t) => ({
				...t,
				recent: recent.get(t.tid) ?? [],
				gb: {
					league: 0,
					conf: 0,
					div: 0,
				},
				rank: {
					playoffs: 0,
					league: 0,
					conf: 0,
					div: 0,
				},
			}));

			const orderTeamsOptions = {
				addTiebreakersField: true,
				season: inputs.season,
			};

			const rankingGroups = {
				league: [await orderTeams(teams, teams, orderTeamsOptions)],
				conf: await Promise.all(
					confs.map((conf) =>
						orderTeams(
							teams.filter((t) => t.seasonAttrs.cid === conf.cid),
							teams,
							orderTeamsOptions,
						),
					),
				),
				div: await Promise.all(
					divs.map((div) =>
						orderTeams(
							teams.filter((t) => t.seasonAttrs.did === div.did),
							teams,
							orderTeamsOptions,
						),
					),
				),
			};

			for (const [type, groups] of helpers.entries(rankingGroups)) {
				for (const group of groups) {
					for (const [i, t] of group.entries()) {
						if (!usePts) {
							t.gb[type] =
								i === 0 ? 0 : helpers.gb(group[0]!.seasonAttrs, t.seasonAttrs);
						}
						t.rank[type] = i + 1;
					}
				}
			}

			for (const t of teams) {
				t.rank.playoffs = playoffsByConf ? t.rank.conf : t.rank.league;
				if (t.rank.playoffs > maxPlayoffSeed) {
					t.rank.playoffs = -1;
				}
			}

			// Don't show tiebreakers when everyone is tied 0-0
			let showTiebreakers = false;
			for (const t of teams) {
				if (
					t.seasonAttrs.won > 0 ||
					t.seasonAttrs.lost > 0 ||
					t.seasonAttrs.tied > 0 ||
					t.seasonAttrs.otl > 0
				) {
					showTiebreakers = true;
					break;
				}
			}

			let ties = false;
			let otl = false;
			for (const t of teams) {
				if (t.seasonAttrs.tied > 0) {
					ties = true;
				}
				if (t.seasonAttrs.otl > 0) {
					otl = true;
				}
				if (ties && otl) {
					break;
				}
			}

			const playIn =
				inputs.season === g.get("season")
					? g.get("playIn")
					: rankingGroups.league[0]!.some(
							(t) => t.seasonAttrs.clinchedPlayoffs === "w",
						);

			return {
				confs,
				divs,
				maxPlayoffSeed,
				maxPlayoffSeedNoPlayIn,
				numPlayoffByes,
				playIn,
				playoffsByConf,
				pointsFormula,
				rankingGroups,
				season: inputs.season,
				showTiebreakers,
				ties: hasTies(inputs.season) || ties,
				otl: g.get("otl", inputs.season) || otl,
				tiebreakers: getTiebreakers(inputs.season),
				type: inputs.type,
				usePts,
			};
		}
	},
});
