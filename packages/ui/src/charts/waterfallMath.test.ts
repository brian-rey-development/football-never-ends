import { assert, describe, test } from "vitest";
import {
	finalLevel,
	runningSteps,
	waterfallDomain,
	wrapLabel,
} from "./waterfallMath.ts";

describe("waterfall", () => {
	test("steps float from the running level", () => {
		const bars = runningSteps({ value: 18.2 }, [
			{ delta: 31.5 },
			{ delta: -28 },
			{ delta: -9.1 },
		]);
		assert.deepEqual(
			bars.map((bar) => bar.kind),
			["total", "up", "down", "down"],
		);
		assert.deepEqual(bars[1], { from: 18.2, to: 49.7, kind: "up" });
		assert.approximately(bars[3]!.to, 12.6, 1e-9);
		assert.approximately(finalLevel(bars), 12.6, 1e-9);
	});

	test("an empty list ends at zero and a zero delta counts as up", () => {
		assert.strictEqual(finalLevel([]), 0);
		assert.strictEqual(
			runningSteps({ value: 5 }, [{ delta: 0 }])[1]!.kind,
			"up",
		);
	});

	test("the domain holds zero, the reference and every level", () => {
		const bars = runningSteps({ value: 18 }, [{ delta: 30 }, { delta: -60 }]);
		const [lo, hi] = waterfallDomain(bars, 70);
		assert.isAtMost(lo, -12);
		assert.isAtLeast(hi, 70);
	});

	test("a bar on the lowest edge gets room below it", () => {
		const bars = runningSteps({ value: 10 }, [{ delta: -20 }]);
		const [lo] = waterfallDomain(bars);
		assert.isBelow(lo, -10);
	});

	test("a bar just above the lowest gridline still gets room for its label", () => {
		const bars = runningSteps({ value: 0.12 }, [
			{ delta: 43.48 },
			{ delta: -62.99 },
		]);
		const [lo] = waterfallDomain(bars);
		assert.isBelow(lo, -25);
	});

	test("labels wrap to two lines and cut with an ellipsis", () => {
		assert.deepEqual(wrapLabel("Re-sign QB", 12, 2), ["Re-sign QB"]);
		assert.deepEqual(wrapLabel("Rookie draft pool", 8, 2), [
			"Rookie",
			"draft…",
		]);
		assert.deepEqual(wrapLabel("Extraordinarylongword", 6, 2), ["Extra…"]);
	});
});
