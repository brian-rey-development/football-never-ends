import { section } from "./section.ts";
import { copy } from "../../../copy.ts";

export const scheduleSettings = section("Schedule", [
	{
		key: "numGames",
		godModeRequired: "always",
		type: "int",
		validateWith: ["numGamesDiv", "numGamesConf"],
		validator: (value, output) => {
			if (value < 0) {
				throw new Error(copy.settings.errors.mustNotBeNegative);
			}

			const numGamesDiv = output.numGamesDiv ?? 0;
			const numGamesConf = output.numGamesConf ?? 0;
			if (value < numGamesDiv + numGamesConf) {
				throw new Error(copy.settings.errors.tooManyDivConfGames);
			}
		},
	},
	{
		key: "numGamesDiv",
		type: "intOrNull",
		validator: (value) => {
			if (typeof value === "number" && value < 0) {
				throw new Error(copy.settings.errors.negative);
			}
		},
	},
	{
		key: "numGamesConf",
		type: "intOrNull",
		validator: (value) => {
			if (typeof value === "number" && value < 0) {
				throw new Error(copy.settings.errors.negative);
			}
		},
	},
	{
		key: "tradeDeadline",
		godModeRequired: "existingLeagueOnly",
		type: "float",
		validator: (value) => {
			if (value > 1) {
				throw new Error(copy.settings.errors.aboveOne);
			}
			if (value < 0) {
				throw new Error(copy.settings.errors.belowZero);
			}
		},
	},
	{
		key: "groupScheduleSeries",
		type: "bool",
	},
]);
