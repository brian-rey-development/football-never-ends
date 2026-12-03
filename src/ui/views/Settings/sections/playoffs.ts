import { section } from "./section.ts";
import { copy } from "../../../copy.ts";
import { toWorker } from "../../../util/toWorker.ts";

export const playoffsSettings = section("Playoffs", [
	{
		key: "numGamesPlayoffSeries",
		godModeRequired: "existingLeagueOnly",
		type: "jsonString",
		validateWith: ["numPlayoffByes", "playIn", "playoffsByConf"],
		validator: async (value, output, initialSettings) => {
			if (!Array.isArray(value)) {
				throw new Error(copy.settings.errors.notArray);
			}
			for (const num of value) {
				if (!Number.isInteger(num)) {
					throw new Error(copy.settings.errors.notIntegers);
				}
			}

			const numRounds = value.length;
			await toWorker("main", "validatePlayoffSettings", {
				numRounds,
				numPlayoffByes: output.numPlayoffByes,
				numActiveTeams: initialSettings.numActiveTeams,
				playIn: output.playIn,
				playoffsByConf: output.playoffsByConf,
				confs: initialSettings.confs,
			});
		},
	},
	{
		key: "numPlayoffByes",
		godModeRequired: "existingLeagueOnly",
		type: "int",
		validator: (value) => {
			if (value < 0) {
				throw new Error(copy.settings.errors.belowZero);
			}
		},
	},
	{
		key: "playIn",
		godModeRequired: "existingLeagueOnly",
		type: "bool",
	},
	{
		key: "playoffsByConf",
		godModeRequired: "existingLeagueOnly",
		type: "bool",
	},
	{
		key: "playoffsNumTeamsDiv",
		godModeRequired: "existingLeagueOnly",
		type: "int",
	},
	{
		key: "playoffsReseed",
		godModeRequired: "existingLeagueOnly",
		type: "bool",
	},
]);
