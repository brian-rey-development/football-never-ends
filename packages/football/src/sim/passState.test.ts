import { assert, describe, test } from "vitest";
import {
	PASS_STATE_COUNT,
	PASS_STATE_EDGES,
	passStateCell,
	passStateIndex,
	type PassStateSituation,
} from "./passState.ts";
import { NO_STATE_EFFECT } from "./passModel.ts";
import {
	FITTED_PASS_STATE_EDGES,
	PASS_STATE_FIT,
} from "../generated/passStateFit.ts";
import { passStateEffect } from "./passStateEffect.ts";

const lateGame: PassStateSituation = {
	quarter: 4,
	numPeriods: 4,
	minutesLeft: 1.5,
	quarterMinutes: 15,
	scoreDiff: -3,
};

const at = (rest: Partial<PassStateSituation>): PassStateSituation => ({
	...lateGame,
	...rest,
});

describe("passStateCell", () => {
	test("a bucket ends at its edge and the next one starts just after it", () => {
		PASS_STATE_EDGES.forEach((edge, bucket) => {
			assert.strictEqual(
				passStateCell(at({ minutesLeft: edge }))?.bucket,
				bucket,
			);
		});
		assert.isUndefined(passStateCell(at({ minutesLeft: 2.01 })));
	});

	test("the end of the first half has no deficit and the end of the game has three", () => {
		const half = passStateCell(at({ quarter: 2, scoreDiff: -20 }));
		assert.deepEqual(half, { endOfGame: false, bucket: 3, deficit: 0 });
		const deficits = [-8, -9, 0, 5].map(
			(scoreDiff) => passStateCell(at({ scoreDiff }))?.deficit,
		);
		assert.deepEqual(deficits, [0, 1, 2, 2]);
	});

	test("the first and third quarters and overtime have no state", () => {
		assert.isUndefined(passStateCell(at({ quarter: 1, minutesLeft: 1 })));
		assert.isUndefined(passStateCell(at({ quarter: 3, minutesLeft: 1 })));
		assert.isUndefined(passStateCell(at({ quarter: 5, minutesLeft: 1 })));
	});

	test("the buckets shrink with the quarter, so a 5 minute quarter has them at a third of the clock", () => {
		const short = { quarterMinutes: 5, minutesLeft: 0.5 };
		assert.strictEqual(passStateCell(at(short))?.bucket, 3);
		assert.isUndefined(passStateCell(at({ ...short, minutesLeft: 0.7 })));
	});
});

describe("passStateIndex", () => {
	test("every cell has its own index and the indexes fill the table", () => {
		const indexes = new Set<number>();
		for (const quarter of [2, 4]) {
			for (const minutesLeft of PASS_STATE_EDGES) {
				for (const scoreDiff of [-3, -14, 3]) {
					indexes.add(passStateIndex(at({ quarter, minutesLeft, scoreDiff }))!);
				}
			}
		}
		assert.strictEqual(indexes.size, PASS_STATE_COUNT);
		assert.strictEqual(Math.min(...indexes), 0);
		assert.strictEqual(Math.max(...indexes), PASS_STATE_COUNT - 1);
	});
});

describe("PASS_STATE_FIT", () => {
	test("the table was fitted with the edges the sim uses and has one row per cell", () => {
		assert.deepEqual([...FITTED_PASS_STATE_EDGES], [...PASS_STATE_EDGES]);
		assert.strictEqual(PASS_STATE_FIT.length, PASS_STATE_COUNT);
	});

	test("every row is finite and its factors are positive", () => {
		for (const row of PASS_STATE_FIT) {
			assert.isTrue(
				[row.airShift, row.completionShift, row.yacShift].every(
					Number.isFinite,
				),
			);
			assert.isAbove(row.airScale, 0);
			assert.isAbove(row.interceptionMultiplier, 0);
		}
	});

	test("the last quarter minute of a half throws deeper and completes less than the second minute, by more than the errors of the two cells", () => {
		const Z = 3;
		const [last, , , second] = PASS_STATE_FIT;
		const z = (a: number, b: number, seA: number, seB: number) =>
			(a - b) / Math.sqrt(seA ** 2 + seB ** 2);
		assert.isAbove(
			z(last!.airShift, second!.airShift, last!.airShiftSe, second!.airShiftSe),
			Z,
		);
		assert.isAbove(
			z(
				second!.completionShift,
				last!.completionShift,
				second!.completionShiftSe,
				last!.completionShiftSe,
			),
			Z,
		);
	});
});

describe("passStateEffect", () => {
	test("outside the last two minutes there is no effect", () => {
		assert.strictEqual(
			passStateEffect(at({ minutesLeft: 5 })),
			NO_STATE_EFFECT,
		);
	});

	test("inside them it is the fitted row of the cell", () => {
		const effect = passStateEffect(at({ minutesLeft: 0.2, scoreDiff: -3 }));
		const row = PASS_STATE_FIT[passStateIndex(at({ minutesLeft: 0.2 }))!]!;
		assert.strictEqual(effect.airShift, row.airShift);
		assert.strictEqual(effect.completionShift, row.completionShift);
		assert.strictEqual(
			effect.interceptionMultiplier,
			row.interceptionMultiplier,
		);
	});
});
