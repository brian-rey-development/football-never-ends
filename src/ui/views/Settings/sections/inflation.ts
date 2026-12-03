import { section } from "./section.ts";
import { copy } from "../../../copy.ts";

export const inflationSettings = section("Inflation", [
	{
		key: "inflationMin",
		godModeRequired: "always",
		type: "float",
		decoration: "percent",
		validator: (value, output) => {
			if (value > output.inflationMax) {
				throw new Error(copy.settings.errors.aboveMaximum);
			}
		},
	},
	{
		key: "inflationMax",
		godModeRequired: "always",
		type: "float",
		decoration: "percent",
		validator: (value, output) => {
			if (value < output.inflationMin) {
				throw new Error(copy.settings.errors.belowMinimum);
			}
		},
	},
	{
		key: "inflationAvg",
		godModeRequired: "always",
		type: "float",
		decoration: "percent",
	},
	{
		key: "inflationStd",
		godModeRequired: "always",
		type: "float",
		decoration: "percent",
	},
]);
