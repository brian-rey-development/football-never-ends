import { clamp } from "./math.ts";

const PERCENT = 100;
const MIN_PERCENTILE = 1;
const MAX_PERCENTILE = 99;

export const sum = (values: readonly number[]): number =>
	values.reduce((total, value) => total + value, 0);

export const mean = (values: readonly number[]): number | undefined =>
	values.length === 0 ? undefined : sum(values) / values.length;

/** The mean, or `fallback` for no values. */
export const meanOr = (values: readonly number[], fallback: number): number =>
	mean(values) ?? fallback;

const ascending = (values: readonly number[]): number[] =>
	values.toSorted((a, b) => a - b);

/** The middle value, or the plain average of the two middle ones. */
export const median = (values: readonly number[]): number | undefined => {
	if (values.length === 0) {
		return undefined;
	}
	const sorted = ascending(values);
	const mid = Math.floor(sorted.length / 2);
	return sorted.length % 2 === 1
		? sorted[mid]!
		: (sorted[mid - 1]! + sorted[mid]!) / 2;
};

/** The median, or `fallback` for no values. */
export const medianOr = (values: readonly number[], fallback: number): number =>
	median(values) ?? fallback;

/**
 * Linear interpolation between the two nearest ranks (R-7). `q` is clamped to
 * 0..1 and `sorted` must be ascending.
 */
export const quantileSorted = (
	sorted: readonly number[],
	q: number,
): number | undefined => {
	if (sorted.length === 0) {
		return undefined;
	}
	const position = (sorted.length - 1) * clamp(q, 0, 1);
	const lower = Math.floor(position);
	const upper = Math.ceil(position);
	return (
		sorted[lower]! + (sorted[upper]! - sorted[lower]!) * (position - lower)
	);
};

const squaredDeviations = (values: readonly number[], center: number) =>
	sum(values.map((value) => (value - center) ** 2));

/** Divides by n, the spread of a whole population. */
export const populationVariance = (
	values: readonly number[],
): number | undefined => {
	const center = mean(values);
	return center === undefined
		? undefined
		: squaredDeviations(values, center) / values.length;
};

/** Divides by n - 1, the estimate of a population's spread from a sample. */
const sampleVariance = (values: readonly number[]): number | undefined => {
	const center = mean(values);
	return center === undefined || values.length < 2
		? undefined
		: squaredDeviations(values, center) / (values.length - 1);
};

export const populationSd = (values: readonly number[]): number | undefined => {
	const variance = populationVariance(values);
	return variance === undefined ? undefined : Math.sqrt(variance);
};

export const sampleSd = (values: readonly number[]): number | undefined => {
	const variance = sampleVariance(values);
	return variance === undefined ? undefined : Math.sqrt(variance);
};

type RankOptions = { lowerIsBetter?: boolean };

/**
 * Mid-rank position of `value` in `population` on 0..100: values below it
 * plus half of the ties, over the count. Higher is better unless
 * `lowerIsBetter`, which flips the direction. Undefined for an empty
 * population or a value that is not a number.
 */
export const midRankPercent = (
	value: number,
	population: readonly number[],
	{ lowerIsBetter = false }: RankOptions = {},
): number | undefined => {
	if (population.length === 0 || Number.isNaN(value)) {
		return undefined;
	}
	let below = 0;
	let ties = 0;
	for (const other of population) {
		below += Number(lowerIsBetter ? other > value : other < value);
		ties += Number(other === value);
	}
	return (PERCENT * (below + ties / 2)) / population.length;
};

/**
 * Whole-number percentile on 1..99: the mid-rank percent rounded and clamped,
 * since nobody is at the 0th or the 100th. One value alone sits at 50.
 */
export const percentileRank = (
	value: number,
	population: readonly number[],
	options: RankOptions = {},
): number | undefined => {
	const percent = midRankPercent(value, population, options);
	return percent === undefined
		? undefined
		: clamp(Math.round(percent), MIN_PERCENTILE, MAX_PERCENTILE);
};

/** The mid-rank percent of every distinct value, from one sort. */
export const midRankLookup = (
	population: readonly number[],
): Map<number, number> => {
	const sorted = ascending(population);
	const lookup = new Map<number, number>();
	let start = 0;
	while (start < sorted.length) {
		let end = start;
		while (sorted[end + 1] === sorted[start]) {
			end += 1;
		}
		const ties = end - start + 1;
		lookup.set(sorted[start]!, (PERCENT * (start + ties / 2)) / sorted.length);
		start = end + 1;
	}
	return lookup;
};
