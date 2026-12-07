import g from "../util/g.ts";
import { defineView } from "../util/defineView.ts";
import { validateSeasonOnly } from "../util/processInputs.ts";
import type { TeamStatAttr } from "../../common/types/team.ts";
import { getFormattedAll } from "../core/team/getFormatted.ts";

export default defineView({
	id: "teamStatDists",
	processInputs: validateSeasonOnly,
	load: async ({ inputs, updateEvents, prevInputs }) => {
		if (
			updateEvents.has("firstRun") ||
			(inputs.season === g.get("season") &&
				(updateEvents.has("gameSim") || updateEvents.has("playerMovement"))) ||
			inputs.season !== prevInputs?.season
		) {
			const stats: TeamStatAttr[] = [
				"pts",
				"yds",
				"ply",
				"ydsPerPlay",
				"tov",
				"fmbLost",
				"pssCmp",
				"pss",
				"pssYds",
				"pssTD",
				"pssInt",
				"pssNetYdsPerAtt",
				"rus",
				"rusYds",
				"rusTD",
				"rusYdsPerAtt",
				"pen",
				"penYds",
				"drives",
				"drivesScoringPct",
				"drivesTurnoverPct",
				"avgFieldPosition",
				"timePerDrive",
				"playsPerDrive",
				"ydsPerDrive",
				"ptsPerDrive",
				"oppPts",
				"oppYds",
				"oppPly",
				"oppYdsPerPlay",
				"oppTov",
				"oppFmbLost",
				"oppPssCmp",
				"oppPss",
				"oppPssYds",
				"oppPssTD",
				"oppPssInt",
				"oppPssNetYdsPerAtt",
				"oppRus",
				"oppRusYds",
				"oppRusTD",
				"oppRusYdsPerAtt",
				"oppPen",
				"oppPenYds",
				"oppDrives",
				"oppDrivesScoringPct",
				"oppDrivesTurnoverPct",
				"oppAvgFieldPosition",
				"oppTimePerDrive",
				"oppPlaysPerDrive",
				"oppYdsPerDrive",
				"oppPtsPerDrive",
			];
			const teams = await getFormattedAll({
				attrs: ["tid"],
				seasonAttrs: ["won", "lost"],
				stats,
				season: inputs.season,
			});

			const statsAll: Record<string, number[]> = {};
			const userStats: Record<string, number> = {};
			for (const t of teams) {
				for (const cat of ["seasonAttrs", "stats"] as const) {
					for (const [stat, value] of Object.entries(t[cat])) {
						if (typeof value === "number") {
							(statsAll[stat] ??= []).push(value);
							if (t.tid === g.get("userTid")) {
								userStats[stat] = value;
							}
						}
					}
				}
			}

			return {
				season: inputs.season,
				statsAll,
				userStats,
			};
		}
	},
});
