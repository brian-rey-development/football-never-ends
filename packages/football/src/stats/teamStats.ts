import { upperCaseFirstLetter } from "@fne/kernel";
import { TEAM_ADVANCED_STATS } from "./advancedStats.ts";
import { PLAYER_AND_TEAM_RAW_STATS } from "./playerStats.ts";

const raw = [
	"drives",
	"totStartYds",
	"timePos",
	"pts",

	...PLAYER_AND_TEAM_RAW_STATS,

	// Two point conversions are only recorded for teams
	"tp",
	"tpa",

	...TEAM_ADVANCED_STATS,
] as const;

// raw: recorded directly in game sim
// derived: still stored in database, but not directly recorded in game sim
// not present in this file: transiently derived things, like FG%
export const teamStats = {
	derived: [],
	raw: [
		"gp",
		"min",
		...raw,
		...raw.map((stat) => `opp${upperCaseFirstLetter(stat)}` as const),
	] as const,
};
