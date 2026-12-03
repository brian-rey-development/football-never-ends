import { mean } from "@fne/kernel";

const sumOfProducts = (a: readonly number[], b: readonly number[]) =>
	a.reduce((total, v, i) => total + v * b[i]!, 0);

export const correlation = (xs: readonly number[], ys: readonly number[]) => {
	if (xs.length !== ys.length) {
		throw new Error("correlation needs two series of the same length");
	}
	const meanX = mean(xs) ?? Number.NaN;
	const meanY = mean(ys) ?? Number.NaN;
	const dx = xs.map((x) => x - meanX);
	const dy = ys.map((y) => y - meanY);
	const denominator = Math.sqrt(sumOfProducts(dx, dx) * sumOfProducts(dy, dy));
	if (!(denominator > 0)) {
		throw new Error("correlation needs variance in both series");
	}
	return sumOfProducts(dx, dy) / denominator;
};

const averageRanks = (values: readonly number[]) => {
	const order = values.map((_, i) => i).sort((a, b) => values[a]! - values[b]!);
	const ranks = new Array<number>(values.length);
	let start = 0;
	while (start < order.length) {
		let end = start;
		while (
			end + 1 < order.length &&
			values[order[end + 1]!] === values[order[start]!]
		) {
			end += 1;
		}
		for (let i = start; i <= end; i += 1) {
			ranks[order[i]!] = (start + end) / 2;
		}
		start = end + 1;
	}
	return ranks;
};

const MIN_PAIRS = 3;

const hasVariance = (values: readonly number[]) =>
	values.some((v) => v !== values[0]);

export const tryCorrelation = (xs: readonly number[], ys: readonly number[]) =>
	xs.length < MIN_PAIRS || !hasVariance(xs) || !hasVariance(ys)
		? null
		: correlation(xs, ys);

export const trySpearman = (xs: readonly number[], ys: readonly number[]) =>
	tryCorrelation(averageRanks(xs), averageRanks(ys));

export const spearman = (xs: readonly number[], ys: readonly number[]) =>
	correlation(averageRanks(xs), averageRanks(ys));
