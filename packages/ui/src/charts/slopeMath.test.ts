import { assert, describe, test } from "vitest";
import { slopeDomain, spreadLabels } from "./slopeMath.ts";

const gapsOf = (ys: number[]) => {
	const sorted = ys.toSorted((a, b) => a - b);
	return sorted.slice(1).map((y, i) => y - sorted[i]!);
};

describe("slope labels", () => {
	test("labels already apart stay where they are", () => {
		assert.deepEqual(spreadLabels([0, 40, 100], 16, 0, 100), [0, 40, 100]);
	});

	test("crowded labels are pushed to the minimum gap", () => {
		const out = spreadLabels([50, 52, 54], 16, 0, 100);
		assert.isTrue(gapsOf(out).every((g) => g >= 16 - 1e-9));
	});

	test("labels crowded at the bottom are pulled back inside the plot", () => {
		const out = spreadLabels([98, 99, 100], 16, 0, 100);
		assert.isAtMost(Math.max(...out), 100);
		assert.isAtLeast(Math.min(...out), 0);
		assert.isTrue(gapsOf(out).every((g) => g >= 16 - 1e-9));
	});

	test("the order of the lines is kept, even with equal positions", () => {
		const out = spreadLabels([30, 10, 30, 10], 10, 0, 100);
		assert.isBelow(out[1]!, out[3]!);
		assert.isBelow(out[0]!, out[2]!);
		assert.isBelow(out[3]!, out[0]!);
	});

	test("more labels than room share the space evenly", () => {
		const out = spreadLabels([0, 1, 2, 3], 50, 0, 90);
		assert.deepEqual(out, [0, 30, 60, 90]);
	});

	test("nothing in, nothing out", () => {
		assert.deepEqual(spreadLabels([], 16, 0, 100), []);
	});

	test("the domain covers both states and a flat one is widened", () => {
		assert.deepEqual(slopeDomain([3, 1, 8]), [1, 8]);
		assert.deepEqual(slopeDomain([4, 4]), [3, 5]);
		assert.deepEqual(slopeDomain([3, 8], [0, 10]), [0, 10]);
	});
});
