import { section } from "./section.ts";
import { copy } from "../../../copy.ts";

export const tendenciesSettings = section("Tendencies", [
	{
		key: "pace",
		godModeRequired: "always",
		type: "float",
		validator: (value) => {
			if (value <= 0) {
				throw new Error(copy.settings.errors.mustBePositive);
			}
		},
	},
	{
		key: "foulRateFactor",
		godModeRequired: "always",
		type: "float",
		validator: (value) => {
			if (value > 10) {
				throw new Error(copy.settings.errors.above10);
			}
		},
	},
	{
		key: "passFactor",
		godModeRequired: "always",
		type: "float",
	},
	{
		key: "rushYdsFactor",
		godModeRequired: "always",
		type: "float",
	},
	{
		key: "passYdsFactor",
		godModeRequired: "always",
		type: "float",
	},
	{
		key: "completionFactor",
		godModeRequired: "always",
		type: "float",
	},
	{
		key: "scrambleFactor",
		godModeRequired: "always",
		type: "float",
	},
	{
		key: "sackFactor",
		godModeRequired: "always",
		type: "float",
	},
	{
		key: "fumbleFactor",
		godModeRequired: "always",
		type: "float",
	},
	{
		key: "intFactor",
		godModeRequired: "always",
		type: "float",
	},
	{
		key: "fgAccuracyFactor",
		godModeRequired: "always",
		type: "float",
	},
	{
		key: "fourthDownFactor",
		godModeRequired: "always",
		type: "float",
	},
	{
		key: "onsideFactor",
		godModeRequired: "always",
		type: "float",
	},
	{
		key: "onsideRecoveryFactor",
		godModeRequired: "always",
		type: "float",
	},
]);
