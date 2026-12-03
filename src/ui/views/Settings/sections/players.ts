import { section } from "./section.ts";

export const playersSettings = section("Players", [
	{
		key: "gender",
		type: "string",
		options: ["male", "female"],
	},
	{
		key: "playerBioInfo",
		type: "custom",
	},
	{
		key: "jerseyNumbers",
		type: "custom",
	},
	{
		key: "heightFactor",
		type: "float",
	},
	{
		key: "weightFactor",
		type: "float",
	},
	{
		key: "goatFormula",
		type: "string",
		maxWidth: true,
	},
	{
		key: "goatSeasonFormula",
		type: "string",
		maxWidth: true,
	},
]);
