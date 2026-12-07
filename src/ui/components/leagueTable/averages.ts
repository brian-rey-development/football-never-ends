import type { Column } from "@fne/ui";
import { copy } from "../../copy.ts";

export type MeanFormat<Row> = (col: Column<Row>, mean: number) => string;

const numbersOf = <Row>(col: Column<Row>, rows: readonly Row[]) =>
	rows
		.map((row) => col.sortValue?.(row))
		.filter(
			(value): value is number =>
				typeof value === "number" && Number.isFinite(value),
		);

export const mean = (values: readonly number[]) =>
	values.length === 0
		? undefined
		: values.reduce((sum, value) => sum + value, 0) / values.length;

// Puts the league average of each numeric column in a muted footer row, so a figure is read against the field it came from. The average covers every row given, so pass the whole league and not the page or the filtered list
export const withLeagueAverage = <Row>(
	columns: Column<Row>[],
	rows: readonly Row[],
	format: MeanFormat<Row>,
	label: string = copy.leagueTable.leagueAverage,
): Column<Row>[] =>
	columns.map((col, i) => {
		if (i === 0) {
			return { ...col, note: label };
		}
		const average = mean(numbersOf(col, rows));
		return average === undefined ? col : { ...col, note: format(col, average) };
	});
