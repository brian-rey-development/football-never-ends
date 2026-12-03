import { clamp } from "@fne/kernel";
import type { Domain } from "./scale.ts";

const FLAT_PAD = 1;

export const slopeDomain = (
	values: readonly number[],
	domain?: Domain,
): Domain => {
	if (domain) {
		return domain;
	}
	const lo = Math.min(...values);
	const hi = Math.max(...values);
	return lo === hi ? [lo - FLAT_PAD, hi + FLAT_PAD] : [lo, hi];
};

const byPosition = (ys: readonly number[]) =>
	ys.map((_, i) => i).sort((a, b) => ys[a]! - ys[b]! || a - b);

// Label positions pushed apart to a minimum gap, nearest their line end, kept inside the plot, in the order the lines were given
export const spreadLabels = (
	ys: readonly number[],
	minGap: number,
	lo: number,
	hi: number,
): number[] => {
	if (ys.length === 0) {
		return [];
	}
	const order = byPosition(ys);
	const gap =
		ys.length > 1 ? Math.min(minGap, (hi - lo) / (ys.length - 1)) : minGap;
	const placed = order.map((i) => clamp(ys[i]!, lo, hi));
	for (let k = 1; k < placed.length; k++) {
		placed[k] = Math.max(placed[k]!, placed[k - 1]! + gap);
	}
	const last = placed.length - 1;
	placed[last] = Math.min(placed[last]!, hi);
	for (let k = placed.length - 2; k >= 0; k--) {
		placed[k] = Math.min(placed[k]!, placed[k + 1]! - gap);
	}
	const out = new Array<number>(ys.length).fill(0);
	order.forEach((original, k) => {
		out[original] = placed[k]!;
	});
	return out;
};
