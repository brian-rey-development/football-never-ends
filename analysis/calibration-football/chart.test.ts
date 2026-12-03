import { assert, describe, test } from "vitest";
import { axisTicks, niceAxis, renderChart, tickDecimals } from "./chart.ts";

describe("niceAxis", () => {
	test("positive values start at zero", () => {
		const axis = niceAxis(0, 72);
		assert.strictEqual(axis.min, 0);
		assert.isAtLeast(axis.max, 72);
	});

	test("negative values extend the axis below zero", () => {
		const axis = niceAxis(-0.4, 0.8);
		assert.isBelow(axis.min, 0);
		assert.isAtMost(axis.min, -0.4);
		assert.isAtLeast(axis.max, 0.8);
	});

	test("ticks include zero and have no duplicate labels at a small step", () => {
		const axis = niceAxis(0, 0.9);
		const labels = axisTicks(axis).map((t) =>
			t.toFixed(tickDecimals(axis.step)),
		);
		assert.include(labels, (0).toFixed(tickDecimals(axis.step)));
		assert.strictEqual(new Set(labels).size, labels.length);
	});
});

describe("tickDecimals", () => {
	test("follows the step size", () => {
		assert.strictEqual(tickDecimals(10), 0);
		assert.strictEqual(tickDecimals(1), 0);
		assert.strictEqual(tickDecimals(0.5), 1);
		assert.strictEqual(tickDecimals(0.05), 2);
	});
});

describe("renderChart", () => {
	const spec = { title: "t", xLabel: "x", yLabel: "y" };

	test("draws a missing value as n/a, not as a zero bar", () => {
		const svg = renderChart({
			...spec,
			bars: [{ label: "a", sim: null, nfl: 5 }],
		});
		assert.include(svg, "n/a");
		const LEGEND_SWATCHES = 2;
		assert.lengthOf(svg.match(/<rect x=/g)!, LEGEND_SWATCHES + 1);
	});

	test("a negative bar hangs below the zero line with a positive height", () => {
		const svg = renderChart({
			...spec,
			bars: [{ label: "a", sim: -0.3, nfl: 0.5 }],
		});
		const heights = [
			...svg.matchAll(
				/<rect x="[^"]+" y="[^"]+" width="[^"]+" height="([^"]+)"/g,
			),
		].map((m) => Number(m[1]));
		assert.isTrue(heights.every((h) => h >= 0));
		assert.isAbove(Math.max(...heights), 0);
	});
});
