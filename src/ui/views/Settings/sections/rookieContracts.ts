import { section } from "./section.ts";
import { copy } from "../../../copy.ts";

export const rookieContractsSettings = section("Rookie Contracts", [
	{
		key: "draftPickAutoContract",
		godModeRequired: "existingLeagueOnly",
		type: "bool",
	},
	{
		key: "draftPickAutoContractPercent",
		godModeRequired: "existingLeagueOnly",
		type: "float",
		decoration: "percent",
	},
	{
		key: "draftPickAutoContractRounds",
		godModeRequired: "existingLeagueOnly",
		type: "int",
	},
	{
		key: "rookieContractLengths",
		godModeRequired: "always",
		type: "jsonString",
		validator: (value) => {
			if (!Array.isArray(value)) {
				throw new Error(copy.settings.errors.notArray);
			}
			for (const num of value) {
				if (!Number.isInteger(num)) {
					throw new Error(copy.settings.errors.notIntegers);
				}
			}
		},
	},
	{
		key: "rookiesCanRefuse",
		godModeRequired: "existingLeagueOnly",
		type: "bool",
	},
]);
