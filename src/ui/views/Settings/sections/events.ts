import { section } from "./section.ts";
import { copy } from "../../../copy.ts";

export const eventsSettings = section("Events", [
	{
		key: "aiTradesFactor",
		godModeRequired: "always",
		type: "float",
	},
	{
		key: "aiJerseyRetirement",
		godModeRequired: "always",
		type: "bool",
	},
	{
		key: "tragicDeathRate",
		godModeRequired: "always",
		type: "float",
	},
	{
		key: "tragicDeaths",
		type: "custom",
	},
	{
		key: "fakeAgeProb",
		type: "float",
		validator: (value) => {
			if (value < 0 || value > 1) {
				throw new Error(copy.settings.errors.notProbability);
			}
		},
	},
	{
		key: "brotherRate",
		type: "float",
	},
	{
		key: "sonRate",
		type: "float",
	},
	{
		key: "minRetireAge",
		godModeRequired: "always",
		type: "int",
	},
	{
		key: "forceRetireAge",
		godModeRequired: "always",
		type: "int",
	},
	{
		key: "forceRetireSeasons",
		godModeRequired: "always",
		type: "int",
	},
	{
		key: "hofFactor",
		type: "float",
	},
]);
