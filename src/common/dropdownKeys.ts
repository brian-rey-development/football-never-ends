import { TEAM_STATS_TABLES } from "./statsTables.ts";

const playoffs = ["regularSeason", "playoffs"] as const;

const statTypes: readonly string[] = [
	"passing",
	"rushingReceiving",
	"blocking",
	"defense",
	"kicking",
	"punting",
	"returns",
];

const statTypesAdv: readonly string[] = [
	...statTypes,
	"advancedPassing",
	"advancedRushingReceiving",
	"advancedCoverage",
];

const teamOpponentAdvanced = Object.keys(TEAM_STATS_TABLES);

// Keys of dropdown options that are used in URLs. The UI adds labels to make the dropdown options, and the worker validates URL params against these, so they can't get out of sync.
export const dropdownKeys = {
	playoffs,
	playoffsCombined: [...playoffs, "combined"] as const,
	shows: ["10", "all"] as const,
	statTypesAdv,

	// Game highs can't be plotted, since each value is a tuple of the stat and the game it happened in
	statTypesDists: statTypesAdv.filter((key) => key !== "gameHighs"),
	statTypesStrict: ["totals"] as readonly ("perGame" | "per36" | "totals")[],
	teamAdvanced: teamOpponentAdvanced.filter(
		(key) => !key.includes("pponent") && !key.includes("opp"),
	),
	teamOpponentAdvanced,
};

export type SeasonType = (typeof dropdownKeys.playoffsCombined)[number];
