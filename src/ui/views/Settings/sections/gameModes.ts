import { section } from "./section.ts";

export const gameModesSettings = section("Game Modes", [
	{
		key: "spectator",
		type: "bool",
	},
	{
		key: "repeatSeason",
		godModeRequired: "always",
		type: "string",
		options: ["disabled", "playersAndRosters", "players"],
	},
]);
