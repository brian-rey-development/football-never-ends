import { section } from "./section.ts";
import { copy } from "../../../copy.ts";

export const financesSettings = section("Finances", [
	{
		key: "salaryCap",
		godModeRequired: "always",
		type: "float1000",
		decoration: "currency",
		validator: (value) => {
			if (value <= 0) {
				throw new Error(copy.settings.errors.mustBePositive);
			}
		},
	},
	{
		key: "minPayroll",
		godModeRequired: "always",
		type: "float1000",
		decoration: "currency",
	},
	{
		key: "luxuryPayroll",
		godModeRequired: "always",
		type: "float1000",
		decoration: "currency",
	},
	{
		key: "luxuryTax",
		godModeRequired: "always",
		type: "float",
	},
	{
		key: "salaryCapType",
		links: {
			birdException:
				"https://en.wikipedia.org/wiki/NBA_salary_cap#Larry_Bird_exception",
		},
		godModeRequired: "always",
		type: "string",
		options: ["hard", "soft", "none"],
	},
	{
		key: "budget",
		godModeRequired: "always",
		type: "bool",
	},
	{
		key: "softCapTradeSalaryMatch",
		godModeRequired: "always",
		type: "float",
		decoration: "percent",
		validator: (value) => {
			if (value < 0) {
				throw new Error(copy.settings.errors.belowZero);
			}
		},
	},
]);
