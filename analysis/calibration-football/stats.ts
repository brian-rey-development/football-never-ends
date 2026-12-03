import { mean, sampleSd, sum } from "@fne/kernel";
import type { Measurement } from "./types.ts";

export const PERCENT = 100;
const MIN_PAIRS_FOR_CORRELATION = 3;

export const required = <T>(value: T | undefined | null, label: string): T => {
	if (value === undefined || value === null) {
		throw new RangeError(`Missing ${label}`);
	}
	return value;
};

export const ratio = (num: number, den: number): Measurement => ({
	value: den === 0 ? null : num / den,
	n: den,
});

export const Z95 = 1.96;

// The rule of three: after n trials with no event, the 95% upper bound of the rate is 3 / n, so Z95 times this standard error gives that bound
const RULE_OF_THREE = 3;
const ruleOfThreeStandardError = (n: number) => RULE_OF_THREE / (n * Z95);

export const percent = (num: number, den: number): Measurement => {
	if (den === 0) {
		return { value: null, n: 0 };
	}
	const p = num / den;
	const isExtreme = num === 0 || num === den;
	return {
		value: PERCENT * p,
		n: den,
		se:
			PERCENT *
			(isExtreme
				? ruleOfThreeStandardError(den)
				: Math.sqrt((p * (1 - p)) / den)),
	};
};

export const percentile = (
	values: readonly number[],
	fraction: number,
): number | null => {
	if (values.length === 0) {
		return null;
	}
	const sorted = [...values].sort((a, b) => a - b);
	const position = fraction * (sorted.length - 1);
	const lower = Math.floor(position);
	const upper = Math.ceil(position);
	const weight = position - lower;
	return sorted[lower]! * (1 - weight) + sorted[upper]! * weight;
};

export const pearson = (
	xs: readonly number[],
	ys: readonly number[],
): number | null => {
	if (xs.length !== ys.length) {
		throw new Error("pearson needs two series of the same length");
	}
	const meanX = mean(xs);
	const meanY = mean(ys);
	if (
		meanX === undefined ||
		meanY === undefined ||
		xs.length < MIN_PAIRS_FOR_CORRELATION
	) {
		return null;
	}
	const dx = xs.map((x) => x - meanX);
	const dy = ys.map((y) => y - meanY);
	const denominator = Math.sqrt(
		sum(dx.map((d) => d * d)) * sum(dy.map((d) => d * d)),
	);
	if (denominator === 0) {
		return null;
	}
	return sum(dx.map((d, i) => d * dy[i]!)) / denominator;
};

export const average = (values: readonly number[]): Measurement => {
	const sd = sampleSd(values);
	return {
		value: mean(values) ?? null,
		n: values.length,
		...(sd === undefined ? {} : { se: sd / Math.sqrt(values.length) }),
	};
};

const MIN_CLUSTERS = 2;

export const clusteredMean = <T>(
	items: readonly T[],
	cluster: (item: T) => string,
	value: (item: T) => number,
): Measurement => {
	if (items.length === 0) {
		return { value: null, n: 0 };
	}
	const values = items.map(value);
	const avg = sum(values) / values.length;
	const residuals = new Map<string, number>();
	items.forEach((item, i) => {
		const key = cluster(item);
		residuals.set(key, (residuals.get(key) ?? 0) + values[i]! - avg);
	});
	const groups = residuals.size;
	if (groups < MIN_CLUSTERS) {
		return { value: avg, n: items.length };
	}
	const squares = sum([...residuals.values()].map((r) => r * r));
	const variance = (groups / (groups - 1)) * squares;
	return {
		value: avg,
		n: items.length,
		se: Math.sqrt(variance) / items.length,
	};
};

export const clusteredShare = <T>(
	items: readonly T[],
	cluster: (item: T) => string,
	test: (item: T) => boolean,
): Measurement => {
	const share = clusteredMean(items, cluster, (item) =>
		test(item) ? PERCENT : 0,
	);
	const hits = items.filter(test).length;
	if (items.length === 0 || (hits !== 0 && hits !== items.length)) {
		return share;
	}
	const clusters = new Set(items.map(cluster)).size;
	return { ...share, se: PERCENT * ruleOfThreeStandardError(clusters) };
};

export const sdStandardError = (sd: number, n: number) =>
	sd / Math.sqrt(2 * (n - 1));

export const spread = (values: readonly number[]): Measurement => {
	const sd = sampleSd(values);
	if (sd === undefined) {
		return { value: null, n: values.length };
	}
	return {
		value: sd,
		n: values.length,
		se: sdStandardError(sd, values.length),
	};
};

const MIN_PAIRS_FOR_FISHER_Z = 4;

export const fisherZ = (r: number) => Math.atanh(r);

export const fisherStandardError = (n: number) => 1 / Math.sqrt(n - 3);

export const fisherInterval = (
	r: number,
	n: number,
): readonly [number, number] | undefined => {
	if (n < MIN_PAIRS_FOR_FISHER_Z || Math.abs(r) >= 1) {
		return undefined;
	}
	const half = Z95 * fisherStandardError(n);
	return [Math.tanh(fisherZ(r) - half), Math.tanh(fisherZ(r) + half)];
};
