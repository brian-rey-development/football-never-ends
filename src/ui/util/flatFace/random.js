import { makeSeededRandom } from "@fne/kernel";

// The kernel stream starts from the seed as given, so truncate to an unsigned integer first to keep every seed (fractional, negative or NaN) drawing the same portrait as before
export const mulberry32 = (seed) => makeSeededRandom(seed >>> 0);

export const gauss = (rng) =>
	Math.sqrt(-2 * Math.log(Math.max(rng(), 1e-9))) *
	Math.cos(2 * Math.PI * rng());

export const lerp = (a, b, t) => a + (b - a) * t;

export const pick = (rng, weighted) => {
	const total = weighted.reduce((sum, [, w]) => sum + w, 0);
	let r = rng() * total;
	for (const [value, w] of weighted) {
		r -= w;
		if (r <= 0) {
			return value;
		}
	}
	return weighted.at(-1)[0];
};
