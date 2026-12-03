import type { View } from "@fne/contract";

export type LeagueStatsView = View<"leagueStats">;
export type SeasonRow = LeagueStatsView["seasons"][number];

export const statValue = (s: SeasonRow, stat: string) => {
	const value = (s.stats as Record<string, unknown>)[stat];
	return typeof value === "number" && !Number.isNaN(value) ? value : undefined;
};
