import { section } from "./section.ts";

export const newLeagueSettings = section("New League", [
	{
		key: "randomization",
		showOnlyIf: ({ newLeague, hasPlayers }) => newLeague && hasPlayers,
		type: "string",
		options: ["none", "shuffle"],
	},
	{
		key: "equalizeRegions",
		showOnlyIf: ({ newLeague }) => newLeague,
		type: "bool",
	},
	{
		key: "noStartingInjuries",
		godModeRequired: "always",
		showOnlyIf: ({ newLeague, hasPlayers }) => newLeague && hasPlayers,
		type: "bool",
	},
	{
		key: "giveMeWorstRoster",
		showOnlyIf: ({ newLeague }) => newLeague,
		type: "bool",
	},
]);
