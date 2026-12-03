import { assert, describe, test } from "vitest";
import { densityCurve, domainOf, summarize } from "./densityMath.ts";

describe("density", () => {
	test("quartiles interpolate between values", () => {
		assert.deepEqual(summarize([4, 1, 3, 2, 5]), {
			min: 1,
			q1: 2,
			median: 3,
			q3: 4,
			max: 5,
		});
		assert.isUndefined(summarize([]));
	});

	test("the curve peaks at 1 where values bunch up", () => {
		const ys = densityCurve([50, 50, 50, 10], [0, 100]);
		const peak = ys.indexOf(Math.max(...ys));
		assert.strictEqual(Math.max(...ys), 1);
		assert.approximately(peak / (ys.length - 1), 0.5, 0.05);
	});

	test("a constant stat still gets a usable domain", () => {
		assert.deepEqual(domainOf([3, 3]), [3, 4]);
	});
});
