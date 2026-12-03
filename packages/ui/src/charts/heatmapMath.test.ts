import { assert, describe, test } from "vitest";
import { step, type HeatScale } from "./heatmapMath.ts";

const WIN_PCT: HeatScale = { kind: "diverging", center: 0.5, extent: 0.5 };

describe("heatmap step", () => {
	test("a diverging scale puts its center in the middle step", () => {
		assert.strictEqual(step(0.5, WIN_PCT), 4);
		assert.strictEqual(step(0.55, WIN_PCT), 4);
	});

	test("the ends of a diverging scale take steps 1 and 7", () => {
		assert.strictEqual(step(0, WIN_PCT), 1);
		assert.strictEqual(step(1, WIN_PCT), 7);
	});

	test("values beyond the extent stay on the end steps", () => {
		assert.strictEqual(step(-3, WIN_PCT), 1);
		assert.strictEqual(step(9, WIN_PCT), 7);
	});

	test("steps rise with the value", () => {
		const values = [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95];
		assert.deepEqual(
			values.map((v) => step(v, WIN_PCT)),
			[1, 2, 3, 4, 5, 6, 7],
		);
	});

	test("higherIsBetter false turns the scale over", () => {
		const ranks: HeatScale = { kind: "diverging", center: 16.5, extent: 15.5 };
		assert.strictEqual(step(1, ranks, false), 7);
		assert.strictEqual(step(32, ranks, false), 1);
		assert.strictEqual(step(16.5, ranks, false), 4);
	});

	test("a sequential scale runs from the first to the last step", () => {
		const seq: HeatScale = { kind: "sequential", domain: [0, 10] };
		assert.strictEqual(step(0, seq), 1);
		assert.strictEqual(step(10, seq), 7);
		assert.strictEqual(step(5, seq), 4);
		assert.strictEqual(step(0, seq, false), 7);
	});

	test("a flat or broken scale falls back to the middle step", () => {
		assert.strictEqual(step(3, { kind: "sequential", domain: [3, 3] }), 4);
		assert.strictEqual(step(Number.NaN, WIN_PCT), 4);
	});
});
