import { assert, describe, test } from "vitest";
import { dotDomain, sortByValue } from "./dotPlotMath.ts";

describe("dot plot math", () => {
	test("the domain hugs the values unless zero is asked for", () => {
		const [lo, hi] = dotDomain([12, 18, 25]);
		assert.isAbove(lo, 0);
		assert.isAtLeast(hi, 25);
		assert.strictEqual(dotDomain([12, 18, 25], true)[0], 0);
	});

	test("an empty or constant set still gets a usable domain", () => {
		assert.deepEqual(dotDomain([]), [0, 1]);
		const [lo, hi] = dotDomain([5, 5]);
		assert.isBelow(lo, hi);
	});

	test("rows sort without mutating the input", () => {
		const rows = [{ value: 2 }, { value: 9 }, { value: 5 }];
		assert.deepEqual(
			sortByValue(rows, "desc").map((r) => r.value),
			[9, 5, 2],
		);
		assert.deepEqual(
			sortByValue(rows, "asc").map((r) => r.value),
			[2, 5, 9],
		);
		assert.deepEqual(
			sortByValue(rows, "none").map((r) => r.value),
			[2, 9, 5],
		);
	});
});
