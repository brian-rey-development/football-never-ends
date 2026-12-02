import { clamp } from "@fne/kernel";

export const interpolate = (
	knots: readonly number[],
	values: readonly number[],
	x: number,
) => {
	const upper = knots.findIndex((k) => k >= x);
	if (upper === -1) {
		return values.at(-1)!;
	}
	if (upper === 0) {
		return values[0]!;
	}
	const weight = (x - knots[upper - 1]!) / (knots[upper]! - knots[upper - 1]!);
	return values[upper - 1]! * (1 - weight) + values[upper]! * weight;
};

export const odds = (p: number) => p / (1 - p);
export const logit = (p: number) => Math.log(odds(p));

export const finiteOr = (x: number, fallback: number) =>
	Number.isFinite(x) ? x : fallback;

export const nanOr = (x: number, fallback: number) =>
	Number.isNaN(x) ? fallback : x;

const EPSILON = 1e-6;
const MAX_LOG_RATIO = 3;

// Log of a ratio to its neutral value, kept finite when a rating is zero, missing or enormous
export const logRatio = (x: number, neutral: number) =>
	clamp(
		Math.log(clamp(nanOr(x, neutral), EPSILON, Infinity) / neutral),
		-MAX_LOG_RATIO,
		MAX_LOG_RATIO,
	);
