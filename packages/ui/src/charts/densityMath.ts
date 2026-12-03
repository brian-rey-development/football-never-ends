import { populationSd, quantileSorted } from "@fne/kernel";
import type { Domain } from "./scale.ts";

export type Summary = {
	min: number;
	q1: number;
	median: number;
	q3: number;
	max: number;
};

const SAMPLES = 64;
// Silverman's rule of thumb picks a smoothing width from the spread and the sample size
const SILVERMAN = 1.06;
const FIFTH_ROOT = -0.2;
const MIN_BANDWIDTH_SHARE = 0.01;

export const summarize = (values: readonly number[]): Summary | undefined => {
	if (values.length === 0) {
		return undefined;
	}
	const sorted = values.toSorted((a, b) => a - b);
	return {
		min: sorted[0]!,
		q1: quantileSorted(sorted, 0.25)!,
		median: quantileSorted(sorted, 0.5)!,
		q3: quantileSorted(sorted, 0.75)!,
		max: sorted.at(-1)!,
	};
};

const bandwidthOf = (values: readonly number[], [lo, hi]: Domain) => {
	const sd = populationSd(values) ?? 0;
	return Math.max(
		SILVERMAN * sd * values.length ** FIFTH_ROOT,
		(hi - lo) * MIN_BANDWIDTH_SHARE,
	);
};

// A smoothed histogram sampled evenly across the domain, peak scaled to 1
export const densityCurve = (
	values: readonly number[],
	domain: Domain,
): number[] => {
	if (values.length === 0) {
		return [];
	}
	const [lo, hi] = domain;
	const h = bandwidthOf(values, domain);
	const ys = Array.from({ length: SAMPLES }, (_, i) => {
		const x = lo + ((hi - lo) * i) / (SAMPLES - 1);
		return values.reduce(
			(sum, v) => sum + Math.exp(-0.5 * ((x - v) / h) ** 2),
			0,
		);
	});
	const peak = Math.max(...ys);
	return peak > 0 ? ys.map((y) => y / peak) : ys;
};

// Ratings live on 0 to 100, stats use their own observed range
export const domainOf = (values: readonly number[]): Domain => {
	const summary = summarize(values);
	if (!summary || summary.min === summary.max) {
		return [summary?.min ?? 0, (summary?.max ?? 0) + 1];
	}
	return [summary.min, summary.max];
};
