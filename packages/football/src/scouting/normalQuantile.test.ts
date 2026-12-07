import { fmix32, uint32ToOpenUnit } from "@fne/kernel";
import { describe, expect, test } from "vitest";
import { exactInverseNormalCdf, inverseNormalCdf } from "./normalQuantile.ts";

const SWEEP = 2_000_000;
const DRAWS = 1_000_000;
const MAX_TABLE_ERROR = 1.2e-5;
const SIGMAS = 5;

// What a standard normal gives beyond k sds on both sides, to the digits that matter
const TWO_SIDED_TAIL = { 1: 0.317311, 2: 0.0455003, 3: 0.0026998 } as const;

const uniformAt = (i: number) =>
	uint32ToOpenUnit(fmix32(Math.imul(i + 1, 0x9e3779b1)));

describe("inverseNormalCdf", () => {
	test("is within 1e-5 sd of the exact function everywhere", () => {
		let worst = 0;
		for (let i = 0; i < SWEEP; i++) {
			const u = (i + 0.5) / SWEEP;
			worst = Math.max(
				worst,
				Math.abs(inverseNormalCdf(u) - exactInverseNormalCdf(u)),
			);
		}
		expect(worst).toBeLessThan(MAX_TABLE_ERROR);
	});

	test("is exact beyond the table, where the quantile bends fast", () => {
		for (const u of [
			1e-12, 1e-6, 0.001, 0.01, 0.0155, 0.9845, 0.99, 0.999999,
		]) {
			expect(inverseNormalCdf(u)).toBe(exactInverseNormalCdf(u));
		}
	});

	test("only goes up, across the edges of the table too", () => {
		let previous = -Infinity;
		let failures = 0;
		for (let i = 0; i < SWEEP; i++) {
			const value = inverseNormalCdf((i + 0.5) / SWEEP);
			failures += value > previous ? 0 : 1;
			previous = value;
		}
		expect(failures).toBe(0);
	});

	test("is odd around one half", () => {
		for (let i = 0; i < 100_000; i++) {
			const u = uniformAt(i);
			expect(inverseNormalCdf(u) + inverseNormalCdf(1 - u)).toBeCloseTo(0, 6);
		}
	});

	test("gives the textbook quantiles", () => {
		expect(inverseNormalCdf(0.5)).toBeCloseTo(0, 6);
		expect(inverseNormalCdf(0.975)).toBeCloseTo(1.959964, 4);
		expect(inverseNormalCdf(0.8413447)).toBeCloseTo(1, 4);
	});
});

describe("a million hashed draws through inverseNormalCdf", () => {
	const draws = Array.from({ length: DRAWS }, (_, i) =>
		inverseNormalCdf(uniformAt(i)),
	);

	test("have the mean and sd of a standard normal", () => {
		const mean = draws.reduce((a, b) => a + b, 0) / DRAWS;
		const variance = draws.reduce((a, b) => a + (b - mean) ** 2, 0) / DRAWS;
		expect(Math.abs(mean)).toBeLessThan((SIGMAS * 1) / Math.sqrt(DRAWS));
		expect(Math.abs(variance - 1)).toBeLessThan(SIGMAS * Math.sqrt(2 / DRAWS));
	});

	test("have the tails of a standard normal", () => {
		for (const [k, share] of Object.entries(TWO_SIDED_TAIL)) {
			const beyond =
				draws.filter((z) => Math.abs(z) > Number(k)).length / DRAWS;
			const se = Math.sqrt((share * (1 - share)) / DRAWS);
			expect(Math.abs(beyond - share)).toBeLessThan(SIGMAS * se);
		}
	});
});
