import { describe, expect, test } from "vitest";
import { clamp, clamp01, logistic, roundTo } from "./math.ts";

describe("clamp", () => {
	test("keeps a value inside the bounds", () => {
		expect(clamp(5, 0, 10)).toBe(5);
		expect(clamp(0, 0, 10)).toBe(0);
		expect(clamp(10, 0, 10)).toBe(10);
	});

	test("moves a value outside the bounds onto the nearer one", () => {
		expect(clamp(-3, 0, 10)).toBe(0);
		expect(clamp(11, 0, 10)).toBe(10);
		expect(clamp(-Infinity, -1, 1)).toBe(-1);
		expect(clamp(Infinity, -1, 1)).toBe(1);
	});

	test("passes NaN through, so a caller can see the bad input", () => {
		expect(clamp(Number.NaN, 0, 1)).toBeNaN();
	});

	test("lets the upper bound win when the bounds are inverted", () => {
		expect(clamp(5, 10, 0)).toBe(0);
	});
});

describe("clamp01", () => {
	test("clamps to the unit interval", () => {
		expect(clamp01(-0.5)).toBe(0);
		expect(clamp01(0.25)).toBe(0.25);
		expect(clamp01(1.5)).toBe(1);
	});
});

describe("roundTo", () => {
	test("rounds to whole numbers by default and to n decimals on request", () => {
		expect(roundTo(2.5)).toBe(3);
		expect(roundTo(1.2345, 2)).toBe(1.23);
		expect(roundTo(1.2355, 3)).toBe(1.236);
	});

	test("rounds half up, also below zero", () => {
		expect(roundTo(-2.5)).toBe(-2);
		expect(roundTo(-2.51)).toBe(-3);
	});

	test("never returns negative zero", () => {
		expect(Object.is(roundTo(-0.001, 2), 0)).toBe(true);
		expect(Object.is(roundTo(-0.4), 0)).toBe(true);
	});

	test("keeps non finite values", () => {
		expect(roundTo(Infinity, 2)).toBe(Infinity);
		expect(roundTo(Number.NaN)).toBeNaN();
	});
});

describe("logistic", () => {
	test("is one half at zero and symmetric around it", () => {
		expect(logistic(0)).toBe(0.5);
		expect(logistic(2) + logistic(-2)).toBeCloseTo(1, 15);
	});

	test("matches the formula the engine copies used, bit for bit", () => {
		for (const x of [-30, -2.5, -0.1, 0.3, 1, 7.25, 40]) {
			expect(logistic(x)).toBe(1 / (1 + Math.exp(-x)));
		}
	});
});
