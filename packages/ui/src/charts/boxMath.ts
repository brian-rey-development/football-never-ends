import { quantileSorted } from "@fne/kernel";
export type Whisker = "p10p90" | "minmax";

export type BoxStats = {
	low: number;
	q1: number;
	median: number;
	q3: number;
	high: number;
	count: number;
};

const WHISKER_LOW = 0.1;
const WHISKER_HIGH = 0.9;
const QUARTILE = 0.25;
const HALF = 0.5;

const quantileOf = (sorted: readonly number[], q: number): number =>
	quantileSorted(sorted, q)!;

const whiskersOf = (sorted: readonly number[], whisker: Whisker) =>
	whisker === "minmax"
		? ([sorted[0]!, sorted.at(-1)!] as const)
		: ([
				quantileOf(sorted, WHISKER_LOW),
				quantileOf(sorted, WHISKER_HIGH),
			] as const);

// The box is the middle half, the whiskers reach the 10th and 90th percentile so one outlier cannot stretch the row
export const boxStats = (
	values: readonly number[],
	whisker: Whisker = "p10p90",
): BoxStats | undefined => {
	const clean = values.filter(Number.isFinite);
	if (clean.length === 0) {
		return undefined;
	}
	const sorted = clean.toSorted((a, b) => a - b);
	const [low, high] = whiskersOf(sorted, whisker);
	return {
		low,
		q1: quantileOf(sorted, QUARTILE),
		median: quantileOf(sorted, HALF),
		q3: quantileOf(sorted, 1 - QUARTILE),
		high,
		count: sorted.length,
	};
};
