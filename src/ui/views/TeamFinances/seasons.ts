import type { View } from "@fne/contract";

export type SeasonRow = View<"teamFinances">["barData"][number];

const sumOf = (row: SeasonRow, prefix: "revenues" | "expenses") =>
	Object.entries(row)
		.filter(([key]) => key.startsWith(prefix))
		.reduce((sum, [, value]) => sum + Number(value), 0);

export const revenueOf = (row: SeasonRow) => sumOf(row, "revenues");

export const expensesOf = (row: SeasonRow) => sumOf(row, "expenses");

// The worker pads the list with empty seasons up to the count asked for. A real season always has a population
export const playedSeasons = (rows: SeasonRow[]) =>
	rows.filter((row) => row.pop > 0).toReversed();

export const MIN_TREND_SEASONS = 2;
