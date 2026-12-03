import { section } from "./section.ts";
import { copy, fill } from "../../../copy.ts";

export const teamsSettings = section("Teams", [
	{
		key: "minRosterSize",
		godModeRequired: "always",
		type: "int",
		validator: (value, output) => {
			const cutoff = 11;
			if (value < cutoff) {
				throw new Error(fill(copy.settings.errors.atLeastN, { n: cutoff }));
			}
		},
	},
	{
		key: "maxRosterSize",
		godModeRequired: "always",
		type: "int",
	},
]);
