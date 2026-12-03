import { assert, describe, test } from "vitest";
import {
	binCount,
	histogram,
	labelPlaces,
	MAX_BINS,
	MIN_BINS,
} from "./histogramMath.ts";

const RAMP = Array.from({ length: 250 }, (_, i) => i / 2.5);

describe("histogram", () => {
	test("the bin count stays between 8 and 24", () => {
		assert.strictEqual(binCount([1, 2, 3]), MIN_BINS);
		assert.strictEqual(binCount([]), MIN_BINS);
		assert.strictEqual(binCount([5, 5, 5, 5]), MIN_BINS);
		const huge = Array.from({ length: 100000 }, (_, i) => i % 1000);
		assert.strictEqual(binCount(huge), MAX_BINS);
	});

	test("a larger even sample asks for more bins than a small one", () => {
		const small = Array.from({ length: 20 }, (_, i) => i);
		assert.isAtLeast(binCount(RAMP), binCount(small));
	});

	test("every value lands in exactly one bin", () => {
		const bins = histogram(RAMP, 10, [0, 100]);
		assert.strictEqual(
			bins.reduce((sum, bin) => sum + bin.count, 0),
			RAMP.length,
		);
		assert.strictEqual(bins[0]!.x0, 0);
		assert.strictEqual(bins.at(-1)!.x1, 100);
	});

	test("the top edge counts in the last bin and outside values are dropped", () => {
		const bins = histogram([0, 100, 100, -1, 101], 4, [0, 100]);
		assert.strictEqual(bins[0]!.count, 1);
		assert.strictEqual(bins[3]!.count, 2);
		assert.strictEqual(
			bins.reduce((sum, bin) => sum + bin.count, 0),
			3,
		);
	});

	test("a label flips left near the right edge", () => {
		assert.strictEqual(
			labelPlaces(100, undefined, 400, 120).subject.anchor,
			"start",
		);
		assert.strictEqual(
			labelPlaces(350, undefined, 400, 120).subject.anchor,
			"end",
		);
	});

	test("two labels point away from each other on one row when they fit", () => {
		assert.deepEqual(labelPlaces(200, 150, 600, 120), {
			subject: { anchor: "start", row: 0 },
			reference: { anchor: "end", row: 0 },
		});
	});

	test("a subject at the right edge pushes the reference label up a row", () => {
		const places = labelPlaces(560, 300, 600, 120);
		assert.deepEqual(places.subject, { anchor: "end", row: 0 });
		assert.strictEqual(places.reference.row, 0);
		const close = labelPlaces(560, 470, 600, 120);
		assert.strictEqual(close.reference.row, 1);
	});
});
