import type { ReactNode } from "react";
import type { Column } from "@fne/ui";
import { fill, copy } from "../../copy.ts";

export type PlotPoint<Row> = { x: number; y: number; row: Row };

export type PlotAxis<Row> = {
	title: string;
	desc?: string;
	format: (value: number, row: Row) => ReactNode;
	// A stat or place where the lowest value is the best, so its rank counts up from the smallest
	lowFirst: boolean;
};

export type PlottedRow<Row> = PlotPoint<Row> & {
	xRank: number;
	yRank: number;
};

// 1 is the best. Equal values share a place, and the next place skips as many as were tied
const places = (values: readonly number[], lowFirst: boolean) => {
	const best = values.toSorted((a, b) => (lowFirst ? a - b : b - a));
	const first = new Map<number, number>();
	best.forEach((value, i) => {
		if (!first.has(value)) {
			first.set(value, i + 1);
		}
	});
	return values.map((value) => first.get(value)!);
};

// Each plotted row with its place on both axes, among the rows plotted
export const plottedRows = <Row,>(
	points: readonly PlotPoint<Row>[],
	axes: readonly [PlotAxis<Row>, PlotAxis<Row>],
): PlottedRow<Row>[] => {
	const xRanks = places(
		points.map((point) => point.x),
		axes[0].lowFirst,
	);
	const yRanks = places(
		points.map((point) => point.y),
		axes[1].lowFirst,
	);
	return points.map((point, i) => ({
		...point,
		xRank: xRanks[i]!,
		yRank: yRanks[i]!,
	}));
};

const axisColumns = <Row,>(
	key: "x" | "y",
	axis: PlotAxis<Row>,
): Column<PlottedRow<Row>>[] => [
	{
		key,
		label: axis.title,
		tip: axis.desc,
		ascendingFirst: axis.lowFirst,
		sortValue: (row) => row[key],
		cell: (row) => axis.format(row[key], row.row),
	},
	{
		key: `${key}Rank`,
		label: fill(copy.leagueTable.axisRank, { stat: axis.title }),
		tip: copy.leagueTable.axisRankTip,
		ascendingFirst: true,
		sortValue: (row) => row[`${key}Rank`],
		cell: (row) => row[`${key}Rank`],
	},
];

// The table under a scatter: who each dot is, both values and the place each value holds among the plotted rows
export const plottedColumns = <Row,>(
	first: Column<PlottedRow<Row>>,
	axes: readonly [PlotAxis<Row>, PlotAxis<Row>],
): Column<PlottedRow<Row>>[] => [
	first,
	...axisColumns("x", axes[0]),
	...axisColumns("y", axes[1]),
];

export const plottedSort = <Row,>(axis: PlotAxis<Row>) =>
	({ key: "x", dir: axis.lowFirst ? "asc" : "desc" }) as const;
