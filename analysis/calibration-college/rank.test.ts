import { assert, describe, test } from "vitest";
import { correlation, spearman, trySpearman, tryCorrelation } from "./rank.ts";

const PLACES = 4;

describe("correlation", () => {
	test("is 1 for a perfect linear relation", () => {
		assert.closeTo(correlation([1, 2, 3], [2, 4, 6]), 1, 1e-12);
	});

	test("rejects series of different lengths", () => {
		assert.throws(() => correlation([1, 2], [1]), /same length/);
	});

	test("rejects a series with no variance", () => {
		assert.throws(() => correlation([1, 1, 1], [1, 2, 3]), /variance/);
	});
});

describe("spearman", () => {
	test("gives tied values their average rank", () => {
		assert.strictEqual(
			spearman([1, 2, 3, 4], [0, 0, 5, 9]).toFixed(PLACES),
			"0.9487",
		);
	});

	test("is -1 when the order is reversed", () => {
		assert.closeTo(spearman([1, 2, 3], [9, 4, 1]), -1, 1e-12);
	});
});

describe("tryCorrelation", () => {
	test("is null when a series has no variance", () => {
		assert.isNull(tryCorrelation([1, 1, 1], [1, 2, 3]));
	});

	test("is null with fewer than three pairs", () => {
		assert.isNull(tryCorrelation([1, 2], [1, 2]));
	});

	test("matches correlation when it is defined", () => {
		assert.closeTo(tryCorrelation([1, 2, 3], [2, 4, 6]) ?? 0, 1, 1e-12);
	});
});

describe("trySpearman", () => {
	test("is null when every value is tied", () => {
		assert.isNull(trySpearman([1, 2, 3], [0, 0, 0]));
	});
});
