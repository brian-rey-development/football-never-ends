import { clamp } from "./math.ts";

export type Range = { est: number; lo: number; hi: number };

export type RangeTuple = readonly [lo: number, hi: number];

/** Half width of a 90% interval, in standard deviations. */
const Z_90 = 1.645;

type RangeScale = { min: number; max: number; z: number };

const RATING_SCALE: RangeScale = { min: 0, max: 100, z: Z_90 };

/**
 * An interval around `est`, `scale.z` standard deviations each way, bounds
 * rounded to whole numbers and kept inside `scale`.
 */
export const rangeFromSd = (
	est: number,
	sd: number,
	scale: RangeScale = RATING_SCALE,
): Range => ({
	est,
	lo: Math.round(clamp(est - scale.z * sd, scale.min, scale.max)),
	hi: Math.round(clamp(est + scale.z * sd, scale.min, scale.max)),
});

/** Undefined when either part is missing, never a single exact number. */
export const rangeFromTuple = (
	est: number | undefined,
	tuple: RangeTuple | undefined,
): Range | undefined =>
	est === undefined || tuple === undefined
		? undefined
		: { est, lo: tuple[0], hi: tuple[1] };

/** A missing tuple collapses the range onto the estimate. */
export const rangeOrPoint = (
	est: number,
	tuple: RangeTuple | undefined,
): Range => ({ est, lo: tuple?.[0] ?? est, hi: tuple?.[1] ?? est });

/**
 * Outward to multiples of `step`, never collapsing to a single value, so a
 * range never looks more precise than it is.
 */
export const snapRange = (
	{ lo, hi }: Pick<Range, "lo" | "hi">,
	step: number,
): RangeTuple => {
	const low = Math.floor(lo / step) * step;
	const high = Math.ceil(hi / step) * step;
	return [low, Math.max(high, low + step)];
};
