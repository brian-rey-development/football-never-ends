import { assert, describe, test } from "vitest";
import { boxStats } from "./boxMath.ts";
import { summarize } from "./densityMath.ts";

const ONE_TO_ELEVEN = [11, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

describe("box stats", () => {
	test("quartiles agree with the density summary", () => {
		const stats = boxStats(ONE_TO_ELEVEN, "minmax")!;
		const summary = summarize(ONE_TO_ELEVEN)!;
		assert.strictEqual(stats.q1, summary.q1);
		assert.strictEqual(stats.median, summary.median);
		assert.strictEqual(stats.q3, summary.q3);
	});

	test("p10p90 whiskers ignore the extremes", () => {
		const stats = boxStats(ONE_TO_ELEVEN)!;
		assert.strictEqual(stats.low, 2);
		assert.strictEqual(stats.high, 10);
	});

	test("minmax whiskers reach the extremes", () => {
		const stats = boxStats([50, 1, 2, 3, 4], "minmax")!;
		assert.strictEqual(stats.low, 1);
		assert.strictEqual(stats.high, 50);
	});

	test("one outlier barely moves the default whisker", () => {
		const base = Array.from({ length: 99 }, (_, i) => i);
		const stats = boxStats([...base, 5000])!;
		assert.isBelow(stats.high, 100);
	});

	test("no values give no box and bad values are dropped", () => {
		assert.isUndefined(boxStats([]));
		assert.isUndefined(boxStats([Number.NaN]));
		assert.strictEqual(boxStats([1, Number.NaN, 3])!.count, 2);
	});
});
