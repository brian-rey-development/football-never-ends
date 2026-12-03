import { assert, describe, test } from "vitest";
import {
	clusteredMean,
	clusteredShare,
	fisherInterval,
	pearson,
	percent,
	percentile,
	sdStandardError,
} from "./stats.ts";

const TOLERANCE = 1e-9;

describe("intervals", () => {
	test("binomial standard error of a rate", () => {
		const m = percent(50, 100);
		assert.strictEqual(m.value, 50);
		assert.approximately(m.se!, 5, TOLERANCE);
	});

	test("a rate of zero or one hundred percent keeps a rule of three standard error", () => {
		const zero = percent(0, 300);
		assert.strictEqual(zero.value, 0);
		assert.approximately(zero.se! * 1.96, 1, TOLERANCE);
		assert.approximately(percent(300, 300).se!, zero.se!, TOLERANCE);
		assert.isAbove(percent(1, 300).se!, 0);
	});

	test("a clustered share with no hits is bounded by the number of clusters", () => {
		const items = ["a", "a", "b", "c"];
		const share = clusteredShare(
			items,
			(i) => i,
			() => false,
		);
		assert.strictEqual(share.value, 0);
		assert.approximately(share.se! * 1.96, 100, TOLERANCE);
	});

	test("cluster standard error matches the plain one for single-item clusters", () => {
		const items = [1, 2, 3, 4, 5, 6];
		const m = clusteredMean(items, String, (x) => x);
		const mean = 3.5;
		const sd = Math.sqrt(
			items.reduce((a, x) => a + (x - mean) ** 2, 0) / (items.length - 1),
		);
		assert.approximately(m.se!, sd / Math.sqrt(items.length), TOLERANCE);
	});

	test("shared cluster effects widen the interval", () => {
		const items = [
			...Array.from({ length: 50 }, () => ({ team: "a", hit: true })),
			...Array.from({ length: 50 }, () => ({ team: "b", hit: false })),
		];
		const clustered = clusteredShare(
			items,
			(i) => i.team,
			(i) => i.hit,
		);
		assert.isAbove(clustered.se!, percent(50, 100).se!);
	});

	test("standard error of a standard deviation shrinks with sample size", () => {
		assert.isBelow(sdStandardError(10, 1000), sdStandardError(10, 100));
	});

	test("Fisher interval is symmetric in z and stays inside minus one to one", () => {
		const [low, high] = fisherInterval(0.5, 103)!;
		assert.isBelow(low, 0.5);
		assert.isAbove(high, 0.5);
		assert.isBelow(high, 1);
		assert.isUndefined(fisherInterval(0.5, 3));
	});
});

describe("percentile", () => {
	test("interpolates between order statistics", () => {
		assert.strictEqual(percentile([1, 2, 3, 4], 0.5), 2.5);
		assert.strictEqual(percentile([1, 2, 3, 4], 0), 1);
		assert.strictEqual(percentile([1, 2, 3, 4], 1), 4);
	});

	test("an empty list has no percentile", () => {
		assert.isNull(percentile([], 0.5));
	});

	test("does not reorder the input", () => {
		const values = [3, 1, 2];
		percentile(values, 0.5);
		assert.deepEqual(values, [3, 1, 2]);
	});
});

describe("pearson", () => {
	test("perfect positive and negative lines", () => {
		assert.approximately(pearson([1, 2, 3, 4], [2, 4, 6, 8])!, 1, TOLERANCE);
		assert.approximately(pearson([1, 2, 3, 4], [8, 6, 4, 2])!, -1, TOLERANCE);
	});

	test("a constant series has no correlation", () => {
		assert.isNull(pearson([1, 2, 3], [5, 5, 5]));
	});

	test("too few pairs has no correlation", () => {
		assert.isNull(pearson([1, 2], [1, 2]));
	});

	test("mismatched lengths are rejected", () => {
		assert.throws(() => pearson([1, 2, 3], [1, 2]), /same length/);
	});
});
