import { assert, describe, test } from "vitest";
import { stack } from "./stackMath.ts";

const SERIES = [{ key: "qb" }, { key: "ol" }, { key: "dead" }];

describe("stack", () => {
	test("segments pile up in series order whatever their order in the data", () => {
		const { rects, totals } = stack(
			[
				{
					key: "2027",
					segments: [
						{ key: "dead", value: 3 },
						{ key: "qb", value: 30 },
						{ key: "ol", value: 20 },
					],
				},
			],
			SERIES,
		);
		assert.deepEqual(
			rects.map((rect) => [rect.seriesKey, rect.y0, rect.y1]),
			[
				["qb", 0, 30],
				["ol", 30, 50],
				["dead", 50, 53],
			],
		);
		assert.strictEqual(totals["2027"], 53);
	});

	test("the maximum is the tallest column", () => {
		const { max } = stack(
			[
				{ key: "a", segments: [{ key: "qb", value: 10 }] },
				{ key: "b", segments: [{ key: "qb", value: 25 }] },
			],
			SERIES,
		);
		assert.strictEqual(max, 25);
	});

	test("missing, negative and unknown segments add nothing", () => {
		const { rects, totals, max } = stack(
			[
				{
					key: "a",
					segments: [
						{ key: "qb", value: -5 },
						{ key: "kicker", value: 9 },
					],
				},
			],
			SERIES,
		);
		assert.strictEqual(totals.a, 0);
		assert.strictEqual(max, 0);
		assert.isTrue(rects.every((rect) => rect.y0 === rect.y1));
	});

	test("no columns give an empty stack", () => {
		assert.deepEqual(stack([], SERIES), { rects: [], totals: {}, max: 0 });
	});
});
