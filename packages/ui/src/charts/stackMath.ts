type StackSegment = { key: string; value: number };

export type StackColumn = {
	key: string;
	segments: readonly StackSegment[];
};

type StackRect = {
	columnKey: string;
	seriesKey: string;
	value: number;
	y0: number;
	y1: number;
};

export type Stacked = {
	rects: StackRect[];
	totals: Record<string, number>;
	max: number;
};

// Each column's segments piled in series order from the bottom. Values below zero count as zero and keys outside the series are left out, so a stack never grows backward
export const stack = (
	columns: readonly StackColumn[],
	series: readonly { key: string }[],
): Stacked => {
	const rects: StackRect[] = [];
	const totals: Record<string, number> = {};
	for (const column of columns) {
		let level = 0;
		for (const { key } of series) {
			const found = column.segments.find((segment) => segment.key === key);
			const value = Math.max(0, found?.value ?? 0);
			rects.push({
				columnKey: column.key,
				seriesKey: key,
				value,
				y0: level,
				y1: level + value,
			});
			level += value;
		}
		totals[column.key] = level;
	}
	return { rects, totals, max: Math.max(0, ...Object.values(totals)) };
};
