import { section } from "./section.ts";
import { copy, fill } from "../../../copy.ts";
import { TIEBREAKERS } from "../../../../common/constants.ts";
import { toWorker } from "../../../util/toWorker.ts";

export const standingsSettings = section("Standings", [
	{
		key: "tiebreakers",
		godModeRequired: "existingLeagueOnly",
		type: "jsonString",
		validator: (value) => {
			if (!Array.isArray(value)) {
				throw new Error(copy.settings.errors.notArray);
			}
			for (const key of value) {
				if (typeof key !== "string") {
					throw new Error(copy.settings.errors.notStrings);
				}
				if (!Object.hasOwn(TIEBREAKERS, key)) {
					throw new Error(
						fill(copy.settings.errors.invalidTiebreaker, { key }),
					);
				}
			}
		},
		maxWidth: true,
	},
	{
		key: "pointsFormula",
		godModeRequired: "existingLeagueOnly",
		validator: async (value) => {
			await toWorker("main", "validatePointsFormula", value);
		},
		type: "string",
	},
]);
