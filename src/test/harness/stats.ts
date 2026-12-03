import { meanOr, populationVariance, sampleSd } from "@fne/kernel";

const Z_95_TWO_SIDED = 1.96;
const Z_95_ONE_SIDED = 1.645;
const TERTILE_COUNT = 3;

export const mean = (xs: readonly number[]): number => meanOr(xs, Number.NaN);

export const sd = (xs: readonly number[]): number => sampleSd(xs) ?? Number.NaN;

export const variance = (xs: readonly number[]): number =>
	populationVariance(xs) ?? Number.NaN;

export const covariance = (xs: readonly number[], ys: readonly number[]) => {
	const mx = mean(xs);
	const my = mean(ys);
	return mean(xs.map((x, i) => (x - mx) * (ys[i]! - my)));
};

export const correlation = (xs: readonly number[], ys: readonly number[]) =>
	covariance(xs, ys) / Math.sqrt(variance(xs) * variance(ys));

export const meanCi95 = (xs: readonly number[]) => {
	const m = mean(xs);
	const half = (Z_95_TWO_SIDED * sd(xs)) / Math.sqrt(xs.length);
	return { mean: m, low: m - half, high: m + half };
};

export const welch = (a: readonly number[], b: readonly number[]) => {
	const diff = mean(a) - mean(b);
	const se = Math.sqrt(sd(a) ** 2 / a.length + sd(b) ** 2 / b.length);
	if (se === 0) {
		return { diff, se, z: diff === 0 ? 0 : Math.sign(diff) * Infinity };
	}
	return { diff, se, z: diff / se };
};

// Two sided 95 percent points of Student's t for 1 to 30 degrees of freedom
const T_95 = [
	12.706, 4.303, 3.182, 2.776, 2.571, 2.447, 2.365, 2.306, 2.262, 2.228, 2.201,
	2.179, 2.16, 2.145, 2.131, 2.12, 2.11, 2.101, 2.093, 2.086, 2.08, 2.074,
	2.069, 2.064, 2.06, 2.056, 2.052, 2.048, 2.045, 2.042,
];

// Between two rows of the table the value is read on a straight line, which is never below the true one. Past the table the first two terms of the Cornish-Fisher series are within 0.001 of it. With less than one degree of freedom there is no usable threshold.
export const tCritical95 = (df: number): number => {
	if (!(df >= 1)) {
		return Number.NaN;
	}
	if (df >= T_95.length) {
		const z = Z_95_TWO_SIDED;
		const second = (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * df ** 2);
		return z + (z ** 3 + z) / (4 * df) + second;
	}
	const below = T_95[Math.floor(df) - 1] ?? Number.NaN;
	const above = T_95[Math.ceil(df) - 1] ?? Number.NaN;
	return below + (above - below) * (df - Math.floor(df));
};

// Welch-Satterthwaite degrees of freedom of a difference, from the standard error and the degrees of freedom of each side
export const welchDf = (
	seA: number,
	dfA: number,
	seB: number,
	dfB: number,
): number => {
	const [a, b] = [seA ** 2, seB ** 2];
	const spread = (a === 0 ? 0 : a ** 2 / dfA) + (b === 0 ? 0 : b ** 2 / dfB);
	return (a + b) ** 2 / spread;
};

export const pearson = (
	xs: readonly number[],
	ys: readonly number[],
): number => {
	const mx = mean(xs);
	const my = mean(ys);
	let sxy = 0;
	let sxx = 0;
	let syy = 0;
	xs.forEach((x, i) => {
		const dx = x - mx;
		const dy = (ys[i] ?? Number.NaN) - my;
		sxy += dx * dy;
		sxx += dx * dx;
		syy += dy * dy;
	});
	return sxx === 0 || syy === 0 ? Number.NaN : sxy / Math.sqrt(sxx * syy);
};

export const fisherCi95 = (r: number, n: number) => {
	if (n <= 3) {
		return { low: -1, high: 1 };
	}
	const z = Math.atanh(r);
	const half = Z_95_TWO_SIDED / Math.sqrt(n - 3);
	return { low: Math.tanh(z - half), high: Math.tanh(z + half) };
};

export const tertiles = <T>(rows: readonly T[], key: (row: T) => number) => {
	const sorted = [...rows].sort((a, b) => key(a) - key(b));
	const third = Math.floor(sorted.length / TERTILE_COUNT);
	return {
		low: sorted.slice(0, third),
		mid: sorted.slice(third, sorted.length - third),
		high: sorted.slice(sorted.length - third),
	};
};

export const equivalent = (diff: number, se: number, margin: number) =>
	Math.abs(diff) + Z_95_ONE_SIDED * se <= margin;

type LabeledSample = { label: string; x: number[] };

const columnMoments = (rows: readonly LabeledSample[], dims: number) =>
	Array.from({ length: dims }, (_, d) => {
		const col = rows.map((r) => r.x[d] ?? 0);
		const spread = sd(col);
		return { mean: mean(col), sd: spread > 0 ? spread : 1 };
	});

const standardize = (
	x: readonly number[],
	moments: ReturnType<typeof columnMoments>,
) => moments.map((m, d) => ((x[d] ?? 0) - m.mean) / m.sd);

const centroids = (rows: readonly LabeledSample[], dims: number) => {
	const moments = columnMoments(rows, dims);
	const byLabel = new Map<string, number[][]>();
	for (const row of rows) {
		const points = byLabel.get(row.label) ?? [];
		points.push(standardize(row.x, moments));
		byLabel.set(row.label, points);
	}
	const centers = [...byLabel].map(([label, points]) => ({
		label,
		center: moments.map((_, d) => mean(points.map((p) => p[d] ?? 0))),
	}));
	return { moments, centers };
};

const rankLabels = (
	sample: LabeledSample,
	model: ReturnType<typeof centroids>,
): string[] => {
	const z = standardize(sample.x, model.moments);
	return model.centers
		.map(({ label, center }) => ({
			label,
			dist: center.reduce((a, c, d) => a + (c - (z[d] ?? 0)) ** 2, 0),
		}))
		.sort((a, b) => a.dist - b.dist)
		.map((c) => c.label);
};

export const nearestCentroid = (
	samples: readonly LabeledSample[],
	opts: { topK: number },
) => {
	const dims = samples[0]?.x.length ?? 0;
	const confusion: Record<string, Record<string, number>> = {};
	let hits = 0;
	samples.forEach((sample, i) => {
		const training = samples.filter((_, j) => j !== i);
		const ranked = rankLabels(sample, centroids(training, dims));
		hits += ranked.slice(0, opts.topK).includes(sample.label) ? 1 : 0;
		const row = (confusion[sample.label] ??= {});
		const guess = ranked[0] ?? "";
		row[guess] = (row[guess] ?? 0) + 1;
	});
	return { accuracy: hits / samples.length, confusion };
};

export const binomialUpper = (n: number, p: number, alpha: number): number => {
	if (p <= 0) {
		return 1;
	}
	if (p >= 1) {
		return n + 1;
	}
	const logPmf = logBinomialPmf(n, p);
	let tail = 0;
	let k = n;
	while (k >= 0 && tail + Math.exp(logPmf[k] ?? -Infinity) < alpha) {
		tail += Math.exp(logPmf[k] ?? -Infinity);
		k -= 1;
	}
	return k + 1;
};

const logBinomialPmf = (n: number, p: number) => {
	const logChoose = [0];
	for (let k = 1; k <= n; k++) {
		logChoose.push((logChoose[k - 1] ?? 0) + Math.log((n - k + 1) / k));
	}
	return logChoose.map(
		(lc, k) => lc + k * Math.log(p) + (n - k) * Math.log(1 - p),
	);
};

// Acklam's rational approximation of the inverse of the standard normal distribution, within 1.2e-9 of it
const ACKLAM_A = [
	-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
	1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
];
const ACKLAM_B = [
	-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
	6.680131188771972e1, -1.328068155288572e1,
];
const ACKLAM_C = [
	-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
	-2.549732539343734, 4.374664141464968, 2.938163982698783,
];
const ACKLAM_D = [
	7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
	3.754408661907416,
];
const ACKLAM_LOW = 0.02425;

const horner = (coefficients: readonly number[], x: number) =>
	coefficients.reduce((total, c) => total * x + c, 0);

const tailQuantile = (p: number) => {
	const q = Math.sqrt(-2 * Math.log(p));
	return horner(ACKLAM_C, q) / (horner(ACKLAM_D, q) * q + 1);
};

export const normalQuantile = (p: number): number => {
	if (!(p > 0 && p < 1)) {
		return Number.NaN;
	}
	if (p < ACKLAM_LOW) {
		return tailQuantile(p);
	}
	if (p > 1 - ACKLAM_LOW) {
		return -tailQuantile(1 - p);
	}
	const q = p - 0.5;
	const r = q * q;
	return (horner(ACKLAM_A, r) * q) / (horner(ACKLAM_B, r) * r + 1);
};

const ALPHA = 0.05;

// The two sided 95 percent point when the error rate is shared by a family of rows
export const bonferroniZ = (rows: number) =>
	normalQuantile(1 - ALPHA / (2 * Math.max(1, rows)));
