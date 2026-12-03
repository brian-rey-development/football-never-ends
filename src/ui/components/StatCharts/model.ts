import { summarize } from "@fne/ui";

export type ChartRow = {
	id: number;
	name: string;
	tag?: string;
	href: string;
	mine: boolean;
	value: (stat: string) => number | undefined;
};

export type StatPair = {
	x: string;
	y: string;
	// Rates only mean something past a workload, so rows below a share of the busiest one are left out
	volume?: string;
	invertY?: boolean;
};

export type Direction = "asc" | "desc";

const QUALIFY_SHARE = 0.25;
const LEADERS_SHOWN = 10;

export const qualified = (rows: ChartRow[], volume: string | undefined) => {
	if (volume === undefined) {
		return rows;
	}
	const top = Math.max(0, ...rows.map((row) => row.value(volume) ?? 0));
	return rows.filter(
		(row) => (row.value(volume) ?? 0) >= top * QUALIFY_SHARE && top > 0,
	);
};

const withValue = (rows: ChartRow[], stat: string) =>
	rows.flatMap((row) => {
		const value = row.value(stat);
		return value === undefined || Number.isNaN(value) ? [] : [{ row, value }];
	});

// A stat where every row has the same value, such as all zeros before the first game, ranks and spreads nothing, so it gets no charts
export const hasSpread = (rows: ChartRow[], stat: string) => {
	const values = withValue(rows, stat).map(({ value }) => value);
	return values.length > 1 && Math.max(...values) > Math.min(...values);
};

export const leadersOf = (rows: ChartRow[], stat: string, dir: Direction) =>
	withValue(rows, stat)
		.toSorted((a, b) =>
			dir === "desc" ? b.value - a.value : a.value - b.value,
		)
		.slice(0, LEADERS_SHOWN);

export const spreadOf = (rows: ChartRow[], stat: string) => {
	const values = withValue(rows, stat);
	const summary = summarize(values.map((v) => v.value));
	return summary ? { values, median: summary.median } : undefined;
};

// The user's best row on the measure, so the distribution marks where his team stands
export const bestMine = (
	values: { row: ChartRow; value: number }[],
	dir: Direction,
) =>
	values
		.filter((v) => v.row.mine)
		.toSorted((a, b) =>
			dir === "desc" ? b.value - a.value : a.value - b.value,
		)[0];

// With tagMine the user's row is the subject, drawn large and named
export const pairPoints = (rows: ChartRow[], pair: StatPair, tagMine = false) =>
	rows.flatMap((row) => {
		const x = row.value(pair.x);
		const y = row.value(pair.y);
		return x === undefined || y === undefined
			? []
			: [
					{
						id: row.id,
						name: row.name,
						x,
						y,
						mine: row.mine,
						subject: tagMine && row.mine,
						href: row.href,
						tag: row.tag,
					},
				];
	});
