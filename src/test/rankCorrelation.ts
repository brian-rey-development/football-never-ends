import { mean } from "./harness/stats.ts";

const rank = (xs: readonly number[]) => {
	const order = xs
		.map((x, i) => [x, i] as const)
		.toSorted((a, b) => a[0] - b[0]);
	const ranks = new Array<number>(xs.length).fill(0);
	for (const [r, [, i]] of order.entries()) {
		ranks[i] = r;
	}
	return ranks;
};

// Spearman's rank correlation, which is Pearson's on the ranks. Ties are ranked in the order they come, which is enough for values that are not rounded.
export const spearman = (xs: readonly number[], ys: readonly number[]) => {
	const a = rank(xs);
	const b = rank(ys);
	const ma = mean(a);
	const mb = mean(b);
	let covariance = 0;
	let varA = 0;
	let varB = 0;
	for (const [i, x] of a.entries()) {
		const dx = x - ma;
		const dy = b[i]! - mb;
		covariance += dx * dy;
		varA += dx * dx;
		varB += dy * dy;
	}
	return covariance / Math.sqrt(varA * varB);
};
