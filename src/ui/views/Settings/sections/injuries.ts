import { section } from "./section.ts";

export const injuriesSettings = section("Injuries", [
	{
		key: "injuryRate",
		godModeRequired: "always",
		type: "float",
	},
	{
		key: "stopOnInjuryGames",
		type: "int",
		partners: ["stopOnInjury"],
	},
	{
		key: "injuries",
		type: "custom",
	},
]);
