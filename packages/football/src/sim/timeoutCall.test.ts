import { assert, describe, test } from "vitest";
import { TIMEOUT_RATES, TIMEOUT_TABLE_SHAPE } from "../generated/clockFit.ts";
import {
	timeoutCell,
	timeoutIndex,
	TIMEOUT_CELLS,
	TIMEOUT_SHAPE,
	type TimeoutClockClass,
	type TimeoutSituation,
} from "./clockRules.ts";
import { chooseTimeout, timeoutRate } from "./timeoutCall.ts";

const FINAL_MINUTES: TimeoutSituation = {
	quarter: 4,
	numPeriods: 4,
	minutesLeft: 1.5,
	quarterMinutes: 15,
	scoreDiff: -3,
};

describe("the committed timeout table", () => {
	test("was generated for the layout in clockRules.ts", () => {
		assert.deepEqual(TIMEOUT_TABLE_SHAPE, TIMEOUT_SHAPE);
	});

	test("has one entry for every cell, each a finite chance", () => {
		assert.strictEqual(TIMEOUT_RATES.length, TIMEOUT_CELLS);
		for (const rate of TIMEOUT_RATES) {
			assert.isTrue(Number.isFinite(rate) && rate >= 0 && rate <= 1);
		}
	});

	test("a timeout is likelier with the clock running than stopped, summed over the cells", () => {
		const { left, buckets, margins, clockClasses } = TIMEOUT_SHAPE;
		const cellsPerClass = left * buckets * margins;
		const sums = [0, 0, 0];
		for (const [index, rate] of TIMEOUT_RATES.entries()) {
			sums[Math.floor(index / cellsPerClass) % clockClasses]! += rate;
		}
		assert.isAbove(sums[0]!, sums[1]!);
	});
});

describe("timeoutIndex", () => {
	test("refuses a cell outside the table instead of reading a neighbor", () => {
		const cell = timeoutCell(FINAL_MINUTES, "offense", "running", 2);
		assert.throws(() => timeoutIndex({ ...cell, left: -1 }), RangeError);
		assert.throws(
			() => timeoutIndex({ ...cell, bucket: TIMEOUT_SHAPE.buckets }),
			RangeError,
		);
	});
});

describe("timeoutRate", () => {
	test("is the fitted chance at the NFL's quarter length", () => {
		const cell = timeoutCell(FINAL_MINUTES, "defense", "stopped", 2);
		assert.strictEqual(
			timeoutRate(FINAL_MINUTES, "defense", "stopped", 2),
			TIMEOUT_RATES[timeoutIndex(cell)],
		);
	});

	test("scales with the quarter, so a half's timeouts are spread over its snaps", () => {
		const short = { ...FINAL_MINUTES, quarterMinutes: 5, minutesLeft: 0.5 };
		const long = { ...FINAL_MINUTES, quarterMinutes: 30, minutesLeft: 3 };
		const base = timeoutRate(FINAL_MINUTES, "defense", "running", 2);
		assert.isAbove(base, 0);
		assert.closeTo(timeoutRate(short, "defense", "running", 2), base * 3, 1e-9);
		assert.closeTo(timeoutRate(long, "defense", "running", 2), base / 2, 1e-9);
	});

	test("is never above one", () => {
		const tiny = { ...FINAL_MINUTES, quarterMinutes: 0.01 };
		assert.isAtMost(timeoutRate(tiny, "defense", "running", 3), 1);
	});
});

describe("a kneel", () => {
	const leading: TimeoutSituation = { ...FINAL_MINUTES, scoreDiff: 3 };

	test("is not given the rate of a run, which a trailing defense answers with a timeout more often, by how much the bench rows on late timeouts hold", () => {
		for (const left of [1, 2, 3]) {
			const run = timeoutRate(leading, "defense", "running", left);
			const kneel = timeoutRate(leading, "defense", "kneel", left);
			assert.isBelow(kneel, run);
		}
	});
});

describe("chooseTimeout", () => {
	const left = { offense: 3, defense: 3 };
	const choose = (draw: number, clockClass: TimeoutClockClass, sides = left) =>
		chooseTimeout({
			situation: FINAL_MINUTES,
			left: sides,
			clockClass,
			draw,
		});

	test("the offense takes the low draws, the defense the next ones, and nobody the rest", () => {
		const offense = timeoutRate(FINAL_MINUTES, "offense", "running", 3);
		const defense = timeoutRate(FINAL_MINUTES, "defense", "running", 3);
		assert.strictEqual(choose(0, "running"), "offense");
		assert.strictEqual(choose(offense + defense / 2, "running"), "defense");
		assert.isUndefined(choose(offense + defense + 1e-9, "running"));
	});

	test("a side with none left never calls one", () => {
		assert.isUndefined(choose(0, "running", { offense: 0, defense: 0 }));
		assert.strictEqual(
			choose(0, "running", { offense: 0, defense: 2 }),
			"defense",
		);
	});

	test("on a stopped clock a draw succeeds at the stopped cells' rates and no more often", () => {
		const offense = timeoutRate(FINAL_MINUTES, "offense", "stopped", 3);
		const defense = timeoutRate(FINAL_MINUTES, "defense", "stopped", 3);
		const DRAWS = 100_000;
		let called = 0;
		for (let i = 0; i < DRAWS; i += 1) {
			called += choose((i + 0.5) / DRAWS, "stopped") === undefined ? 0 : 1;
		}
		assert.closeTo(called / DRAWS, offense + defense, 1e-4);
	});
});
