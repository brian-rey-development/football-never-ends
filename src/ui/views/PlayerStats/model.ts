import { PLAYER_STATS_TABLES } from "../../../common/statsTables.ts";
import { copy, fill } from "../../copy.ts";
import type { View } from "@fne/contract";

export type StatsView = View<"playerStats">;
export type StatRow = StatsView["players"][number];
export type SeasonChoice = StatsView["season"];
type SeasonType = StatsView["playoffs"];

export const CATEGORIES = [
	{ id: "passing", label: copy.players.shared.statCategories.passing },
	{
		id: "rushingReceiving",
		label: copy.players.shared.statCategories.rushingReceiving,
	},
	{ id: "blocking", label: copy.players.shared.statCategories.blocking },
	{ id: "defense", label: copy.players.shared.statCategories.defense },
	{ id: "kicking", label: copy.players.shared.statCategories.kicking },
	{ id: "punting", label: copy.players.shared.statCategories.punting },
	{ id: "returns", label: copy.players.shared.statCategories.returns },
	{
		id: "advancedPassing",
		label: copy.players.shared.statCategories.advancedPassing,
	},
	{
		id: "advancedRushingReceiving",
		label: copy.players.shared.statCategories.advancedRushingReceiving,
	},
	{
		id: "advancedCoverage",
		label: copy.players.shared.statCategories.advancedCoverage,
	},
] as const;

export const SEASON_TYPES: { id: SeasonType; label: string }[] = [
	{ id: "regularSeason", label: copy.terms.regularSeason.label },
	{ id: "playoffs", label: copy.terms.playoffs.label },
	{ id: "combined", label: copy.playerStats.combined },
];

// Each table opens on the stat a scout would rank that group by first
const LEAD_STAT: Record<string, string> = {
	passing: "pssYds",
	rushingReceiving: "ydsFromScrimmage",
	blocking: "pbwr",
	defense: "defTck",
	kicking: "kickingPts",
	punting: "pntYds",
	returns: "allPurposeYds",
	advancedPassing: "drbEpa",
	advancedRushingReceiving: "rusEpa",
	advancedCoverage: "covTgt",
};

const FALLBACK_STAT = "av";

export const leadStat = (statType: string) =>
	LEAD_STAT[statType] ?? FALLBACK_STAT;

export const categoryName = (statType: string) =>
	CATEGORIES.find((c) => c.id === statType)?.label ??
	(PLAYER_STATS_TABLES as Record<string, { name: string }>)[statType]?.name ??
	statType;

export const statValue = (row: StatRow, stat: string) => {
	const value: unknown = (row.stats as Record<string, unknown>)[stat];
	return typeof value === "number" ? value : undefined;
};

// A quarterback's record comes as text such as 9-3, every other stat is a number
export const statText = (row: StatRow, stat: string) => {
	const value: unknown = (row.stats as Record<string, unknown>)[stat];
	return typeof value === "string" ? value : undefined;
};

export const ageOf = (row: StatRow, season: SeasonChoice) =>
	season === "career" ? row.age : row.stats.season - row.born.year;

export const teamOf = (row: StatRow, season: SeasonChoice) =>
	season === "career"
		? { tid: row.tid, abbrev: row.abbrev }
		: { tid: row.stats.tid, abbrev: row.stats.abbrev };

export const rowKey = (row: StatRow, season: SeasonChoice) =>
	season === "all" ? `${row.pid}-${row.stats.season}` : String(row.pid);

export const seasonLabel = (season: SeasonChoice) =>
	season === "career"
		? copy.terms.career.label
		: season === "all"
			? copy.playerStats.everySeason
			: fill(copy.players.shared.seasonContext, { season });
