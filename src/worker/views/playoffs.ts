import { InvalidPlayoffSettingsError } from "../core/season/genPlayoffSeries.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import type { PlayoffSeries } from "../../common/types/playoffs.ts";
import { defineView } from "../util/defineView.ts";
import {
	ORDER_TEAMS_SEASON_ATTRS,
	ORDER_TEAMS_STATS,
	orderTeams,
} from "../util/orderTeams.ts";
import { validateSeasonOnly } from "../util/processInputs.ts";
import { augmentPlayIns, augmentSeries } from "../util/augmentPlayoffs.ts";
import genPlayoffSeries from "../core/season/genPlayoffSeries.ts";
import { getPlayoffsByConf } from "../core/season/getPlayoffsByConf.ts";
import { getFormattedAll } from "../core/team/getFormatted.ts";

type TeamToEdit = {
	tid: number;
	cid: number;
	region: string;
	name: string;
	seed: number | undefined;
	imgURL: string | undefined;
	imgURLSmall: string | undefined;
	record: string;
};

export default defineView({
	id: "playoffs",
	processInputs: validateSeasonOnly,
	load: async ({
		inputs,
		updateEvents,
		prevInputs,
	}): Promise<
		| {
				canEdit: boolean;
				confNames: string[];
				finalMatchups: boolean;
				numGamesPlayoffSeries: number[];
				numGamesToWinSeries: number[];
				playIns: Awaited<ReturnType<typeof augmentPlayIns>> | undefined;
				playoffsByConf: number | false;
				season: number;
				series: Awaited<ReturnType<typeof augmentSeries>>;
				teamsToEdit: TeamToEdit[];
		  }
		| { errorMessage: string }
		| undefined
	> => {
		if (
			updateEvents.has("firstRun") ||
			updateEvents.has("playoffs") ||
			inputs.season !== prevInputs?.season ||
			(inputs.season === g.get("season") && updateEvents.has("gameSim"))
		) {
			let finalMatchups = false;
			let series: PlayoffSeries["series"];
			let playIns: PlayoffSeries["playIns"];

			const playoffSeries = await idb.merged.playoffSeries.get(inputs.season);

			if (playoffSeries) {
				series = playoffSeries.series;
				playIns = playoffSeries.playIns;
				finalMatchups = true;
			} else {
				let result;
				try {
					result = await genPlayoffSeries();
				} catch (error) {
					if (error instanceof InvalidPlayoffSettingsError) {
						return {
							errorMessage: `Invalid playoff settings: ${error.message}`,
						};
					}
					throw error;
				}
				series = result.series;
				playIns = result.playIns;
			}

			const series2 = await augmentSeries(series, inputs.season);
			const playIns2 = playIns
				? await augmentPlayIns(playIns, inputs.season)
				: undefined;

			const confNames = g.get("confs", inputs.season).map((conf) => conf.name); // Display the current or archived playoffs

			const numGamesPlayoffSeries = g.get(
				"numGamesPlayoffSeries",
				inputs.season,
			);

			const playoffsByConf = await getPlayoffsByConf(inputs.season);

			let canEdit =
				finalMatchups && g.get("godMode") && inputs.season === g.get("season");
			if (playIns) {
				for (const playIn of playIns) {
					if (playIn.length > 2) {
						// Play-in tournament started
						canEdit = false;
					}
				}
			}
			if (series.length === 0) {
				canEdit = false;
			} else {
				for (const matchup of series[0]!) {
					if (matchup.home.won > 0 || (matchup.away && matchup.away.won > 0)) {
						canEdit = false;
					}
				}
			}

			let teamsToEdit: TeamToEdit[] = [];
			if (canEdit) {
				const teamsUnsorted = await getFormattedAll({
					attrs: ["tid", "region", "name", "imgURL", "imgURLSmall"],
					seasonAttrs: ORDER_TEAMS_SEASON_ATTRS,
					stats: ORDER_TEAMS_STATS,
					season: g.get("season"),
					active: true,
					showNoStats: true,
				});

				// Sort teams by normal playoff order
				let teams: typeof teamsUnsorted;
				if (playoffsByConf !== false) {
					teams = [];
					const teamsByConf = Map.groupBy(
						teamsUnsorted,
						(t) => t.seasonAttrs.cid,
					);
					for (const teamsConf of teamsByConf.values()) {
						teams.push(...(await orderTeams(teamsConf, teamsUnsorted)));
					}
				} else {
					teams = await orderTeams(teamsUnsorted, teamsUnsorted);
				}

				// All first round matchups
				const matchupsToCheck = [
					...series[0]!,
					...(playIns ? playIns.flatMap((playIn) => playIn.slice(0, 2)) : []),
				];

				const seedsByTid = new Map();
				for (const matchup of matchupsToCheck) {
					seedsByTid.set(matchup.home.tid, matchup.home.seed);
					if (matchup.away && !matchup.away.pendingPlayIn) {
						seedsByTid.set(matchup.away.tid, matchup.away.seed);
					}
				}

				teamsToEdit = teams.map((t) => ({
					tid: t.tid,
					cid: t.seasonAttrs.cid,
					region: t.region,
					name: t.name,
					seed: seedsByTid.get(t.tid),
					imgURL: t.imgURL,
					imgURLSmall: t.imgURLSmall,
					record: helpers.formatRecord(t.seasonAttrs),
				}));
			}

			return {
				canEdit,
				confNames,
				finalMatchups,
				numGamesPlayoffSeries,
				numGamesToWinSeries: numGamesPlayoffSeries.map((numGames, round) =>
					helpers.numGamesToWinRound(round, inputs.season),
				),
				playIns: playIns2,
				playoffsByConf,
				season: inputs.season,
				series: series2,
				teamsToEdit,
			};
		}
	},
});
