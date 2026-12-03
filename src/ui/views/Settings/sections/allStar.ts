import { section } from "./section.ts";
import { copy, fill } from "../../../copy.ts";
import { defaultGameAttributes } from "../../../../common/defaultGameAttributes.ts";

export const allStarSettings = section("All-Star", [
	{
		key: "allStarGame",
		type: "floatOrNull",
		validator: (value) => {
			if (value !== null) {
				if (value > 1) {
					throw new Error(copy.settings.errors.aboveOne);
				}
				if (value < 0 && value !== -1) {
					throw new Error(copy.settings.errors.onlyMinusOne);
				}
			}
		},
	},
	{
		key: "allStarNum",
		type: "int",
		validateWith: ["minRosterSize"],
		validator: (value, output) => {
			if (value < defaultGameAttributes.allStarNum) {
				throw new Error(
					fill(copy.settings.errors.atLeastN, {
						n: defaultGameAttributes.allStarNum,
					}),
				);
			}
		},
	},
	{
		key: "allStarType",
		type: "string",
		options: ["byConf", "top"],
	},
]);
