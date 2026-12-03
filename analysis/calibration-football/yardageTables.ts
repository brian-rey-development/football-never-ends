import { RUN_CLASS_LABELS, runClass } from "@fne/football/sim";

export const MIN_CLASS_COUNT = 1000;
export const MIN_KNOT_SAMPLE = 200;
const QUANTILE_STEP = 0.01;
const QUANTILE_TAIL = [0.001, 0.005, 0.995, 0.999];
const DECIMALS = 2;
const RATE_DECIMALS = 4;

export const round = (v: number, d: number) => Number(v.toFixed(d));
export const roundRate = (v: number) => round(v, RATE_DECIMALS);

export const probabilities = () => {
	const steps = Math.round(1 / QUANTILE_STEP);
	const grid = Array.from({ length: steps + 1 }, (_, i) =>
		Number((i * QUANTILE_STEP).toFixed(DECIMALS)),
	);
	return [...new Set([...grid, ...QUANTILE_TAIL])].sort((a, b) => a - b);
};

const quantile = (sorted: readonly number[], p: number) => {
	const pos = p * (sorted.length - 1);
	const lower = Math.floor(pos);
	const upper = Math.ceil(pos);
	return sorted[lower]! * (1 - (pos - lower)) + sorted[upper]! * (pos - lower);
};

export const quantileTable = (
	values: readonly number[],
	probs: readonly number[],
) => {
	const sorted = [...values].sort((a, b) => a - b);
	return probs.map((p) => round(quantile(sorted, p), DECIMALS));
};

export const requireCount = (label: string, n: number, minimum: number) => {
	if (n < minimum) {
		throw new Error(
			`Class "${label}" has ${n} samples, needs at least ${minimum}`,
		);
	}
};

export type ClassTable = { label: string; n: number; quantiles: number[] };

export const classTable = (
	label: string,
	values: readonly number[],
	probs: readonly number[],
	minimum: number = MIN_CLASS_COUNT,
): ClassTable => {
	requireCount(label, values.length, minimum);
	return { label, n: values.length, quantiles: quantileTable(values, probs) };
};

export const halfWidth = (knot: number) => {
	if (knot < 10) {
		return 1;
	}
	return knot < 20 ? 2 : 4;
};

export type Attempt = { air: number; hit: boolean };

export const windowRate = (
	attempts: readonly Attempt[],
	knot: number,
	width: number = halfWidth(knot),
) => {
	const near = attempts.filter((a) => Math.abs(a.air - knot) <= width);
	requireCount(`air yards near ${knot}`, near.length, MIN_KNOT_SAMPLE);
	return near.filter((a) => a.hit).length / near.length;
};

export const knotRates = (
	attempts: readonly Attempt[],
	knots: readonly number[],
	widthFactor = 1,
) => knots.map((k) => windowRate(attempts, k, halfWidth(k) * widthFactor));

export const runComponents = (
	carries: readonly number[],
	probs: readonly number[],
) =>
	RUN_CLASS_LABELS.map((label, c) => {
		const yds = carries.filter((y) => runClass(y) === c);
		const table = classTable(label, yds, probs);
		return { ...table, share: roundRate(yds.length / carries.length) };
	});

export const assertFinite = (value: unknown, path = "fit"): void => {
	if (typeof value === "number") {
		if (!Number.isFinite(value)) {
			throw new Error(`${path} is not finite`);
		}
		return;
	}
	if (Array.isArray(value)) {
		value.forEach((v, i) => assertFinite(v, `${path}[${i}]`));
		return;
	}
	if (typeof value === "object" && value !== null) {
		for (const [k, v] of Object.entries(value)) {
			assertFinite(v, `${path}.${k}`);
		}
	}
};
