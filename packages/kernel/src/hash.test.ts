import { describe, expect, test } from "vitest";
import {
	fmix32,
	fnv1a,
	goldenHash,
	hash32,
	hashCharsFrom,
	hashString31,
	uint32ToOpenUnit,
	uint32ToUnit,
} from "./hash.ts";

const UINT32_MAX = 2 ** 32 - 1;

describe("hash32", () => {
	test("is pinned, because saved leagues depend on its output", () => {
		expect(hash32([1, 2, 3])).toBe(1190325881);
		expect(hash32([-1, 7])).toBe(3729381494);
		expect(hash32([])).toBe(0);
		expect(hash32([0])).toBe(0);
	});

	test("depends on order and on every value", () => {
		expect(hash32([1, 2])).not.toBe(hash32([2, 1]));
		expect(hash32([1, 2])).not.toBe(hash32([1, 3]));
		expect(hash32([1, 2])).not.toBe(hash32([1, 2, 0, 1]));
	});

	test("always returns an unsigned 32 bit integer", () => {
		for (let i = -50; i < 50; i++) {
			const hash = hash32([i, i * 7919, 2 ** 31 + i]);
			expect(Number.isInteger(hash)).toBe(true);
			expect(hash).toBeGreaterThanOrEqual(0);
			expect(hash).toBeLessThanOrEqual(UINT32_MAX);
		}
	});
});

describe("fnv1a", () => {
	test("matches the published 32 bit test vectors", () => {
		expect(fnv1a("")).toBe(0x811c9dc5);
		expect(fnv1a("a")).toBe(0xe40c292c);
		expect(fnv1a("hello")).toBe(0x4f9f2cab);
	});

	test("is sensitive to order", () => {
		expect(fnv1a("ab")).not.toBe(fnv1a("ba"));
	});
});

describe("fmix32", () => {
	test("matches the murmur3 finalizer vectors", () => {
		expect(fmix32(0)).toBe(0);
		expect(fmix32(1)).toBe(0x514e28b7);
	});

	test("is unsigned and spreads close inputs far apart", () => {
		const a = fmix32(1000);
		const b = fmix32(1001);
		expect(a).toBeGreaterThanOrEqual(0);
		expect(Math.abs(a - b)).toBeGreaterThan(2 ** 24);
	});

	test("accepts a signed input", () => {
		expect(fmix32(-1)).toBe(fmix32(UINT32_MAX));
	});
});

describe("hashCharsFrom", () => {
	test("returns the state itself for no text", () => {
		expect(hashCharsFrom(12345, "")).toBe(12345);
	});

	test("can be continued in pieces", () => {
		expect(hashCharsFrom(hashCharsFrom(7, "foo"), "bar")).toBe(
			hashCharsFrom(7, "foobar"),
		);
	});

	test("depends on the start state and the text", () => {
		expect(hashCharsFrom(1, "a")).not.toBe(hashCharsFrom(2, "a"));
		expect(hashCharsFrom(1, "a")).not.toBe(hashCharsFrom(1, "b"));
	});
});

describe("hashString31", () => {
	test("follows the multiply by 31 rule", () => {
		expect(hashString31("")).toBe(0);
		expect(hashString31("a")).toBe(97);
		expect(hashString31("ab")).toBe(97 * 31 + 98);
	});

	test("stays unsigned for long text", () => {
		const hash = hashString31("a long enough text to overflow thirty two bits");
		expect(hash).toBeGreaterThanOrEqual(0);
		expect(hash).toBeLessThanOrEqual(UINT32_MAX);
	});
});

describe("goldenHash", () => {
	test("is zero for zero and unsigned otherwise", () => {
		expect(goldenHash(0)).toBe(0);
		expect(goldenHash(1)).toBe(2654435761);
		expect(goldenHash(-1)).toBe(2 ** 32 - 2654435761);
	});
});

describe("uint32ToUnit and uint32ToOpenUnit", () => {
	test("map the unsigned range into [0, 1)", () => {
		expect(uint32ToUnit(0)).toBe(0);
		expect(uint32ToUnit(2 ** 31)).toBe(0.5);
		expect(uint32ToUnit(UINT32_MAX)).toBeLessThan(1);
	});

	test("the open form stays strictly inside (0, 1)", () => {
		expect(uint32ToOpenUnit(0)).toBeGreaterThan(0);
		expect(uint32ToOpenUnit(UINT32_MAX)).toBeLessThan(1);
	});
});
