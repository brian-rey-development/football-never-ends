// Acklam's rational approximation of the inverse normal CDF, good to about 1e-9
const A = [
	-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269,
	-30.66479806614716, 2.506628277459239,
] as const;
const B = [
	-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972,
	-13.28068155288572,
] as const;
const C = [
	-0.007784894002430293, -0.3223964580411365, -2.400758277161838,
	-2.549732539343734, 4.374664141464968, 2.938163982698783,
] as const;
const D = [
	0.007784695709041462, 0.3224671290700398, 2.445134137142996,
	3.754408661907416,
] as const;
const ACKLAM_TAIL_START = 0.02425;

const tail = (q: number) =>
	(((((C[0] * q + C[1]) * q + C[2]) * q + C[3]) * q + C[4]) * q + C[5]) /
	((((D[0] * q + D[1]) * q + D[2]) * q + D[3]) * q + 1);

export const exactInverseNormalCdf = (u: number) => {
	if (u < ACKLAM_TAIL_START) {
		return tail(Math.sqrt(-2 * Math.log(u)));
	}
	if (u > 1 - ACKLAM_TAIL_START) {
		return -tail(Math.sqrt(-2 * Math.log(1 - u)));
	}
	const q = u - 0.5;
	const r = q * q;
	return (
		((((((A[0] * r + A[1]) * r + A[2]) * r + A[3]) * r + A[4]) * r + A[5]) *
			q) /
		(((((B[0] * r + B[1]) * r + B[2]) * r + B[3]) * r + B[4]) * r + 1)
	);
};

// A normal is drawn for every node of every rating of every estimate, and the rational function costs about five times what the hash that feeds it does. Between TABLE_EDGE and 1 - TABLE_EDGE the quantile is read from a grid of TABLE_STEPS equal steps of u and interpolated linearly, which is off by at most 1e-5 sd (the curvature of the quantile at the edge, 1400, times a step squared over 8) and takes about a third of the time. The 3% of draws beyond the edges keep the exact function, because the quantile bends too fast there for a grid of equal steps.
const TABLE_STEPS = 4096;
const TABLE_EDGE_STEP = 64;
const TABLE_LOW = TABLE_EDGE_STEP;
const TABLE_HIGH = TABLE_STEPS - TABLE_EDGE_STEP;

const table = new Float64Array(TABLE_STEPS + 1);
for (let i = TABLE_LOW; i <= TABLE_HIGH; i++) {
	table[i] = exactInverseNormalCdf(i / TABLE_STEPS);
}

// The standard normal quantile of u, which must be strictly between 0 and 1
export const inverseNormalCdf = (u: number) => {
	const x = u * TABLE_STEPS;
	if (x < TABLE_LOW || x >= TABLE_HIGH) {
		return exactInverseNormalCdf(u);
	}
	const i = Math.floor(x);
	const lo = table[i]!;
	return lo + (table[i + 1]! - lo) * (x - i);
};
