import { section } from "./section.ts";
import { copy } from "../../../copy.ts";

export const challengeModesSettings = section("Challenge Modes", [
	{
		key: "challengeNoDraftPicks",
		type: "bool",
	},
	{
		key: "challengeNoFreeAgents",
		type: "bool",
	},
	{
		key: "challengeNoTrades",
		type: "bool",
	},
	{
		key: "challengeNoRatings",
		type: "bool",
	},
	{
		key: "challengeLoseBestPlayer",
		type: "bool",
	},
	{
		key: "challengeFiredLuxuryTax",
		type: "bool",
	},
	{
		key: "challengeFiredMissPlayoffs",
		type: "bool",
	},
	{
		key: "challengeSisyphusMode",
		type: "bool",
	},
	{
		key: "challengeThanosMode",
		type: "float",
		decoration: "percent",
		validator: (value) => {
			if (value > 100) {
				throw new Error(copy.settings.errors.above100Percent);
			}
			if (value < 0) {
				throw new Error(copy.settings.errors.belowZeroPercent);
			}
		},
	},
]);
