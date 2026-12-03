import { section } from "./section.ts";
import { copy } from "../../../copy.ts";

export const contractsSettings = section("Contracts", [
	{
		key: "minContract",
		godModeRequired: "always",
		type: "float1000",
		decoration: "currency",
		validator: (value) => {
			if (value < 0) {
				throw new Error(copy.settings.errors.valueNegative);
			}
		},
	},
	{
		key: "maxContract",
		godModeRequired: "always",
		type: "float1000",
		decoration: "currency",
		validateWith: ["minContract"],
		validator: (value, output) => {
			if (value < 0) {
				throw new Error(copy.settings.errors.valueNegative);
			}
			if (value < output.minContract) {
				throw new Error(copy.settings.errors.belowMinContract);
			}
		},
	},
	{
		key: "minContractLength",
		godModeRequired: "always",
		type: "int",
		validator: (value) => {
			if (value < 1) {
				throw new Error(copy.settings.errors.belowOne);
			}
		},
	},
	{
		key: "maxContractLength",
		godModeRequired: "always",
		type: "int",
		validateWith: ["minContractLength"],
		validator: (value, output) => {
			if (value < 1) {
				throw new Error(copy.settings.errors.belowOne);
			}
			if (value < output.minContractLength) {
				throw new Error(copy.settings.errors.belowMinContract);
			}
		},
	},
	{
		key: "playersRefuseToNegotiate",
		godModeRequired: "always",
		type: "bool",
	},
	{
		key: "playerMoodTraits",
		godModeRequired: "existingLeagueOnly",
		type: "bool",
	},
]);
