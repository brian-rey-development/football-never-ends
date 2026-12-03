import { assert, describe, test } from "vitest";
import {
	bandPath,
	linePath,
	sparkDomain,
	sparkPoints,
	sparkX,
	sparkY,
	stripShare,
	symmetricCap,
} from "./sparklineMath.ts";

describe("sparkline", () => {
	test("the default domain spans values and the reference", () => {
		assert.deepEqual(sparkDomain([1, 3], 5), [1, 5]);
		assert.deepEqual(sparkDomain([1, 3], 0), [0, 3]);
	});

	test("a given domain wins so rows share a scale", () => {
		assert.deepEqual(sparkDomain([1, 3], 5, [0, 10]), [0, 10]);
	});

	test("a flat series still gets a usable domain", () => {
		assert.deepEqual(sparkDomain([2, 2]), [1, 3]);
	});

	test("larger values sit nearer the top", () => {
		assert.strictEqual(sparkY(10, [0, 10]), 0);
		assert.strictEqual(sparkY(0, [0, 10]), 100);
		assert.strictEqual(sparkY(99, [0, 10]), 0);
	});

	test("points run left to right and one point sits in the middle", () => {
		const points = sparkPoints([1, 2, 3], [1, 3]);
		assert.deepEqual(
			points.map((p) => p.x),
			[0, 50, 100],
		);
		assert.strictEqual(sparkX(0, 1), 50);
		assert.strictEqual(
			linePath(points),
			"M0.00,100.00 L50.00,50.00 L100.00,0.00",
		);
	});

	test("a band closes into a filled shape and needs two points", () => {
		const path = bandPath(
			[
				{ lo: 0, hi: 5 },
				{ lo: 2, hi: 10 },
			],
			[0, 10],
		);
		assert.strictEqual(
			path,
			"M0.00,50.00 L100.00,0.00 L100.00,80.00 L0.00,100.00 Z",
		);
		assert.strictEqual(bandPath([{ lo: 0, hi: 5 }], [0, 10]), "");
	});

	test("strip bars scale to the cap with wins up", () => {
		assert.strictEqual(stripShare(7, 14), 0.5);
		assert.strictEqual(stripShare(-14, 14), -1);
		assert.strictEqual(stripShare(40, 14), 1);
		assert.strictEqual(stripShare(3, 0), 0);
		assert.strictEqual(symmetricCap([3, -21, 7]), 21);
	});
});
