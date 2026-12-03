import { clamp } from "@fne/kernel";
import type { Domain } from "./scale.ts";
export type Band = { lo: number; hi: number };
export type SparkPoint = { x: number; y: number };

export const SPARK_SPAN = 100;
const MIDDLE = 50;
const FLAT_PAD = 1;

export const sparkDomain = (
	values: readonly number[],
	reference?: number,
	domain?: Domain,
): Domain => {
	if (domain) {
		return domain;
	}
	const all = reference === undefined ? values : [...values, reference];
	const lo = Math.min(...all);
	const hi = Math.max(...all);
	return lo === hi ? [lo - FLAT_PAD, hi + FLAT_PAD] : [lo, hi];
};

const clampSpan = (value: number) => clamp(value, 0, SPARK_SPAN);

// Larger values sit higher, so y counts down from the top edge
export const sparkY = (value: number, [lo, hi]: Domain) =>
	clampSpan(SPARK_SPAN - ((value - lo) / (hi - lo || 1)) * SPARK_SPAN);

export const sparkX = (index: number, count: number) =>
	count < 2 ? MIDDLE : (index / (count - 1)) * SPARK_SPAN;

export const sparkPoints = (
	values: readonly number[],
	domain: Domain,
): SparkPoint[] =>
	values.map((value, i) => ({
		x: sparkX(i, values.length),
		y: sparkY(value, domain),
	}));

const fixed = (n: number) => n.toFixed(2);

export const linePath = (points: readonly SparkPoint[]) =>
	points
		.map((p, i) => `${i === 0 ? "M" : "L"}${fixed(p.x)},${fixed(p.y)}`)
		.join(" ");

// The edge along the top of the band out, then the bottom edge back, so the shape fills between the two
export const bandPath = (band: readonly Band[], domain: Domain) => {
	if (band.length < 2) {
		return "";
	}
	const upper = sparkPoints(
		band.map((b) => b.hi),
		domain,
	);
	const lower = sparkPoints(
		band.map((b) => b.lo),
		domain,
	).reverse();
	return `${linePath(upper)} ${linePath(lower).replace("M", "L")} Z`;
};

export const bandExtent = (band: readonly Band[]) =>
	band.flatMap((b) => [b.lo, b.hi]);

// The share of the half height one amount fills, signed so wins point up. The cap is the amount that fills the whole half
export const stripShare = (value: number, cap: number) =>
	cap > 0 ? clamp(value / cap, -1, 1) : 0;

export const symmetricCap = (values: readonly number[]) =>
	Math.max(0, ...values.map((v) => Math.abs(v)));
