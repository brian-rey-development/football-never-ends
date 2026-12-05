import { makeSeededRandom, type Rng } from "@fne/kernel";
import type { Weighted } from "./types.ts";

// The kernel stream starts from the seed as given, so truncate to an unsigned integer first to keep every seed (fractional, negative or NaN) drawing the same portrait as before
export const mulberry32 = (seed: number): Rng => makeSeededRandom(seed >>> 0);

const MIN_UNIT = 1e-9;

export const gauss = (rng: Rng) =>
	Math.sqrt(-2 * Math.log(Math.max(rng(), MIN_UNIT))) *
	Math.cos(2 * Math.PI * rng());

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const pick = <T>(rng: Rng, weighted: Weighted<T>): T => {
	const total = weighted.reduce((sum, [, w]) => sum + w, 0);
	let r = rng() * total;
	for (const [value, w] of weighted) {
		r -= w;
		if (r <= 0) {
			return value;
		}
	}
	const last = weighted.at(-1);
	if (!last) {
		throw new Error("pick needs at least one choice");
	}
	return last[0];
};

export const choice = <T>(rng: Rng, items: readonly T[]): T => {
	const item = items[Math.floor(rng() * items.length)];
	if (item === undefined) {
		throw new Error("choice needs at least one item");
	}
	return item;
};
