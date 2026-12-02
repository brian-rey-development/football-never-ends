import { describe, expect, test } from "vitest";
import {
	rangeFromSd,
	rangeFromTuple,
	rangeOrPoint,
	snapRange,
} from "./range.ts";

describe("rangeFromSd", () => {
	test("spans z standard deviations each way, rounded", () => {
		expect(rangeFromSd(60, 10)).toEqual({ est: 60, lo: 44, hi: 76 });
	});

	test("keeps the estimate as given", () => {
		expect(rangeFromSd(60.4, 10).est).toBe(60.4);
	});

	test("stays inside the scale", () => {
		expect(rangeFromSd(95, 20)).toEqual({ est: 95, lo: 62, hi: 100 });
		expect(rangeFromSd(3, 20)).toEqual({ est: 3, lo: 0, hi: 36 });
	});

	test("collapses onto the estimate with no uncertainty", () => {
		expect(rangeFromSd(50, 0)).toEqual({ est: 50, lo: 50, hi: 50 });
	});

	test("takes another scale", () => {
		const scale = { min: 0, max: 1, z: 1 };
		expect(rangeFromSd(0.5, 0.3, scale)).toEqual({ est: 0.5, lo: 0, hi: 1 });
	});
});

describe("rangeFromTuple", () => {
	test("joins an estimate and its bounds", () => {
		expect(rangeFromTuple(70, [64, 77])).toEqual({ est: 70, lo: 64, hi: 77 });
	});

	test("is undefined when either part is missing", () => {
		expect(rangeFromTuple(undefined, [1, 2])).toBeUndefined();
		expect(rangeFromTuple(5, undefined)).toBeUndefined();
	});
});

describe("rangeOrPoint", () => {
	test("uses the bounds when there are some", () => {
		expect(rangeOrPoint(70, [64, 77])).toEqual({ est: 70, lo: 64, hi: 77 });
	});

	test("collapses onto the estimate without bounds", () => {
		expect(rangeOrPoint(70, undefined)).toEqual({ est: 70, lo: 70, hi: 70 });
	});
});

describe("snapRange", () => {
	test("widens outward to multiples of the step", () => {
		expect(snapRange({ lo: 62, hi: 71 }, 5)).toEqual([60, 75]);
		expect(snapRange({ lo: 60, hi: 75 }, 5)).toEqual([60, 75]);
	});

	test("never collapses to a single value", () => {
		expect(snapRange({ lo: 60, hi: 60 }, 5)).toEqual([60, 65]);
		expect(snapRange({ lo: 61, hi: 61 }, 5)).toEqual([60, 65]);
	});
});
