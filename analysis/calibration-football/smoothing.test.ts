import { makeSeededRandom, logistic } from "@fne/kernel";
import { assert, describe, test } from "vitest";
import { boundedLogit } from "@fne/football/sim";
import {
	assertMarginalsMatch,
	lastPairSlicing,
	solveShift,
} from "./calibration.ts";
import { addCount, type Cell, type Counts } from "./counts.ts";
import { smoothTable } from "./smoothing.ts";

const SHAPE: Cell = [3, 3, 2, 2];
const SAMPLES_PER_CELL = 4000;
const MAX_RECOVERY_ERROR = 0.03;
const OVERALL_LOGIT = -0.3;

const trueRate = ([a, b, c, d]: Cell) =>
	logistic(OVERALL_LOGIT + 0.5 * a - 0.4 * b + 0.3 * c - 0.6 * d);

const sample = (perCell: number) => {
	const random = makeSeededRandom(7);
	const counts: Counts = new Map();
	for (let a = 0; a < SHAPE[0]; a += 1) {
		for (let b = 0; b < SHAPE[1]; b += 1) {
			for (let c = 0; c < SHAPE[2]; c += 1) {
				for (let d = 0; d < SHAPE[3]; d += 1) {
					for (let i = 0; i < perCell; i += 1) {
						addCount(counts, [a, b, c, d], random() < trueRate([a, b, c, d]));
					}
				}
			}
		}
	}
	return counts;
};

const options = (counts: Counts) => ({
	counts,
	shape: SHAPE,
	pseudoCount: 20,
	marginalPseudoCount: 10,
	calibrate: true,
	decimals: 4,
	allowEmptyMarginals: false,
});

describe("smoothTable", () => {
	test("recovers known rates from plenty of data", () => {
		const table = smoothTable(options(sample(SAMPLES_PER_CELL)));
		for (let a = 0; a < SHAPE[0]; a += 1) {
			for (let b = 0; b < SHAPE[1]; b += 1) {
				for (let c = 0; c < SHAPE[2]; c += 1) {
					for (let d = 0; d < SHAPE[3]; d += 1) {
						assert.closeTo(
							table[a]![b]![c]![d]!,
							trueRate([a, b, c, d]),
							MAX_RECOVERY_ERROR,
						);
					}
				}
			}
		}
	});

	test("fills a cell with no data from the additive parent", () => {
		const counts = sample(SAMPLES_PER_CELL);
		counts.delete("1/1/1/1");
		const table = smoothTable(options(counts));
		assert.closeTo(table[1]![1]![1]![1]!, trueRate([1, 1, 1, 1]), 0.05);
	});

	test("matches the observed totals along distance and zone", () => {
		const counts = sample(50);
		const table = smoothTable(options(counts));
		for (const dimension of [0, 1] as const) {
			assertMarginalsMatch({ table, counts, dimension, tolerance: 0.01 });
		}
	});

	test("refuses a table that rounds a cell to certainty", () => {
		const counts: Counts = new Map();
		for (let i = 0; i < 100_000; i += 1) {
			addCount(counts, [0, 0, 0, 0], true);
			addCount(counts, [0, 0, 0, 1], i % 2 === 0);
		}
		assert.throws(
			() =>
				smoothTable({
					...options(counts),
					shape: [1, 1, 1, 2],
					pseudoCount: 0,
					marginalPseudoCount: 0,
					calibrate: false,
					allowEmptyMarginals: true,
				}),
			/not in \(0, 1\)/,
		);
	});
});

describe("a pair that shrinks toward its slice of the second dimension", () => {
	// Slice 0 of the second dimension always hits and is well observed, the pair 1/0 holds two trials and the rest of the table mostly misses
	const lopsided = () => {
		const counts: Counts = new Map();
		for (let i = 0; i < 400; i += 1) {
			addCount(counts, [0, 0, i % 2, 0], true);
			addCount(counts, [0, 1, i % 2, 0], i % 10 === 0);
			addCount(counts, [1, 1, i % 2, 0], i % 10 === 0);
		}
		addCount(counts, [1, 0, 0, 0], true);
		addCount(counts, [1, 0, 1, 0], true);
		return counts;
	};
	const thinPair = (pairShrinksTowardSecond: boolean) =>
		smoothTable({
			...options(lopsided()),
			shape: [2, 2, 2, 1],
			calibrate: false,
			allowEmptyMarginals: true,
			pairShrinksTowardSecond,
		})[1]![0]![0]![0]!;

	test("keeps the thin pair as certain as its slice", () => {
		assert.isAbove(thinPair(true), 0.99);
	});

	test("without it the thin pair falls toward the rate of the whole table", () => {
		assert.isBelow(thinPair(false), 0.9);
	});
});

describe("calibrating the last pair", () => {
	// The slice (1, 1) of the last pair is seen only in the first zone, where the rest of the table seldom hits and it hits half the time, the way a team that trails late goes for it deep in its own end. The additive parent puts it at the low rate of the zone.
	const interacting = () => {
		const random = makeSeededRandom(11);
		const counts: Counts = new Map();
		for (let a = 0; a < SHAPE[0]; a += 1) {
			for (let b = 0; b < SHAPE[1]; b += 1) {
				for (const [c, d] of [
					[0, 0],
					[0, 1],
					[1, 0],
					[1, 1],
				] as const) {
					const late = c === 1 && d === 1;
					if (late && b > 0) {
						continue;
					}
					const rate = late ? 0.5 : b === 0 ? 0.05 : 0.5;
					for (let i = 0; i < 60; i += 1) {
						addCount(counts, [a, b, c, d], random() < rate);
					}
				}
			}
		}
		return counts;
	};
	const sliceGap = (calibrateLastPair: boolean) => {
		const counts = interacting();
		const table = smoothTable({
			...options(counts),
			pseudoCount: 200,
			allowEmptyMarginals: true,
			calibrateLastPair,
		});
		const slicing = lastPairSlicing(SHAPE);
		let expected = 0;
		let hits = 0;
		for (const { cell, hits: h, trials } of counts.values()) {
			if (slicing.of(cell) === slicing.of([0, 0, 1, 1])) {
				expected += table[cell[0]]![cell[1]]![cell[2]]![cell[3]]! * trials;
				hits += h;
			}
		}
		return Math.abs(expected - hits) / hits;
	};

	test("matches the observed hits of every [score][phase] slice", () => {
		assert.isBelow(sliceGap(true), 0.01);
	});

	test("without it a heavily smoothed slice stays off", () => {
		assert.isAbove(sliceGap(false), 0.05);
	});
});

describe("solveShift", () => {
	test("finds the shift that lands the expected hits on the observed hits", () => {
		const expected = [0.2, 0.4, 0.6, 0.8];
		const shift = solveShift(expected, 2.4);
		const hits = expected.reduce(
			(sum, p) => sum + logistic(boundedLogit(p) + shift),
			0,
		);
		assert.closeTo(hits, 2.4, 1e-6);
	});
});
