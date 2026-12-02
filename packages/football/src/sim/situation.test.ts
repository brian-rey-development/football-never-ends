import { assert, describe, test } from "vitest";
import { PASS_RATES, lookupPassRate } from "../generated/passRates.ts";
import {
	DISTANCE_BUCKETS,
	DOWN_COUNT,
	PHASE_COUNT,
	type TimePhase,
	SCORE_BUCKETS,
	bucketField,
	PHASE_EARLY,
	PHASE_FINAL_MINUTES,
	PHASE_HALF_END_FIRST,
	PHASE_HALF_END_LAST,
	PHASE_LATE_MIDDLE,
	PHASE_LATE_END,
	PHASE_LATE_GAME_OPEN,
	bucketDistance,
	bucketScore,
	fourthDownGoPhase,
	fourthDownPhase,
	getTimePhase,
	shiftLogOdds,
	type GameSituation,
} from "./situation.ts";

describe("bucketDistance", () => {
	test("puts the edges in the expected buckets", () => {
		const cases: [number, number][] = [
			[1, 0],
			[2, 0],
			[3, 1],
			[4, 1],
			[5, 2],
			[7, 2],
			[8, 3],
			[10, 3],
			[11, 4],
			[25, 4],
		];
		for (const [toGo, bucket] of cases) {
			assert.strictEqual(bucketDistance(toGo), bucket, `toGo ${toGo}`);
		}
	});
});

describe("bucketScore", () => {
	test("puts the edges in the expected buckets", () => {
		const cases: [number, number][] = [
			[-30, 0],
			[-9, 0],
			[-8, 1],
			[-1, 1],
			[0, 2],
			[1, 3],
			[8, 3],
			[9, 4],
			[30, 4],
		];
		for (const [diff, bucket] of cases) {
			assert.strictEqual(bucketScore(diff), bucket, `diff ${diff}`);
		}
	});
});

describe("bucketField", () => {
	test("puts the edges in the expected buckets", () => {
		const cases: [number, number][] = [
			[1, 0],
			[2, 0],
			[3, 1],
			[5, 1],
			[6, 2],
			[10, 2],
			[11, 3],
			[20, 3],
			[21, 4],
			[89, 4],
			[90, 5],
			[99, 5],
		];
		for (const [yardsToGoal, bucket] of cases) {
			assert.strictEqual(bucketField(yardsToGoal), bucket, `${yardsToGoal}`);
		}
	});
});

describe("fourthDownGoPhase", () => {
	test("gives each phase of the end of the first half a phase of its own and otherwise matches fourthDownPhase", () => {
		assert.strictEqual(fourthDownGoPhase(PHASE_HALF_END_FIRST), 3);
		assert.strictEqual(fourthDownGoPhase(PHASE_HALF_END_LAST), 4);
		for (const phase of [
			PHASE_EARLY,
			PHASE_LATE_GAME_OPEN,
			PHASE_FINAL_MINUTES,
			PHASE_LATE_MIDDLE,
			PHASE_LATE_END,
		] as const) {
			assert.strictEqual(fourthDownGoPhase(phase), fourthDownPhase(phase));
		}
	});
});

describe("fourthDownPhase", () => {
	test("treats the two phases of the end of the half as early", () => {
		assert.strictEqual(fourthDownPhase(PHASE_HALF_END_FIRST), PHASE_EARLY);
		assert.strictEqual(fourthDownPhase(PHASE_HALF_END_LAST), PHASE_EARLY);
	});

	test("keeps the first phases and folds the two phases of the last three minutes into the last one", () => {
		const phases: TimePhase[] = [
			PHASE_EARLY,
			PHASE_LATE_GAME_OPEN,
			PHASE_FINAL_MINUTES,
			PHASE_LATE_MIDDLE,
			PHASE_LATE_END,
		];
		assert.deepEqual(phases.map(fourthDownPhase), [0, 1, 2, 2, 2]);
	});
});

describe("getTimePhase", () => {
	const base = { numPeriods: 4, lateMinutes: 5 };

	test("splits regulation and overtime by period and clock", () => {
		assert.strictEqual(
			getTimePhase({ ...base, quarter: 3, minutesLeft: 1 }),
			PHASE_EARLY,
		);
		assert.strictEqual(
			getTimePhase({ ...base, quarter: 4, minutesLeft: 5.01 }),
			PHASE_LATE_GAME_OPEN,
		);
		assert.strictEqual(
			getTimePhase({ ...base, quarter: 4, minutesLeft: 5 }),
			PHASE_FINAL_MINUTES,
		);
		assert.strictEqual(
			getTimePhase({ ...base, quarter: 5, minutesLeft: 9 }),
			PHASE_LATE_GAME_OPEN,
		);
		assert.strictEqual(
			getTimePhase({ ...base, quarter: 5, minutesLeft: 4 }),
			PHASE_FINAL_MINUTES,
		);
	});

	test("splits the last five minutes at three and at two", () => {
		const phaseAt = (minutesLeft: number) =>
			getTimePhase({ ...base, quarter: 4, minutesLeft });
		assert.strictEqual(phaseAt(3.01), PHASE_FINAL_MINUTES);
		assert.strictEqual(phaseAt(3), PHASE_LATE_MIDDLE);
		assert.strictEqual(phaseAt(2.01), PHASE_LATE_MIDDLE);
		assert.strictEqual(phaseAt(2), PHASE_LATE_END);
		assert.strictEqual(phaseAt(0.5), PHASE_LATE_END);
	});

	test("splits the last two minutes of the first half at the last minute and leaves the rest of it early", () => {
		const phaseAt = (minutesLeft: number) =>
			getTimePhase({ ...base, quarter: 2, minutesLeft });
		assert.strictEqual(phaseAt(2.01), PHASE_EARLY);
		assert.strictEqual(phaseAt(2), PHASE_HALF_END_FIRST);
		assert.strictEqual(phaseAt(1.01), PHASE_HALF_END_FIRST);
		assert.strictEqual(phaseAt(1), PHASE_HALF_END_LAST);
		assert.strictEqual(phaseAt(0.1), PHASE_HALF_END_LAST);
		assert.strictEqual(
			getTimePhase({ ...base, quarter: 1, minutesLeft: 0.5 }),
			PHASE_EARLY,
		);
	});

	test("scales the end of the half with the quarter", () => {
		const phaseAt = (minutesLeft: number) =>
			getTimePhase({ numPeriods: 4, lateMinutes: 2, quarter: 2, minutesLeft });
		assert.strictEqual(phaseAt(0.81), PHASE_EARLY);
		assert.strictEqual(phaseAt(0.8), PHASE_HALF_END_FIRST);
		assert.strictEqual(phaseAt(0.41), PHASE_HALF_END_FIRST);
		assert.strictEqual(phaseAt(0.4), PHASE_HALF_END_LAST);
	});

	test("uses the late threshold it is given, for example a shorter quarter or overtime", () => {
		const short = { numPeriods: 4, lateMinutes: 4 };
		assert.strictEqual(
			getTimePhase({ ...short, quarter: 4, minutesLeft: 4.5 }),
			PHASE_LATE_GAME_OPEN,
		);
		assert.strictEqual(
			getTimePhase({ ...short, quarter: 4, minutesLeft: 3 }),
			PHASE_FINAL_MINUTES,
		);
		assert.strictEqual(
			getTimePhase({
				numPeriods: 4,
				lateMinutes: 3,
				quarter: 5,
				minutesLeft: 3.5,
			}),
			PHASE_LATE_GAME_OPEN,
		);
	});
});

describe("PASS_RATES", () => {
	test("has one finite probability strictly inside (0, 1) per cell", () => {
		assert.lengthOf(PASS_RATES, DOWN_COUNT);
		for (const byDistance of PASS_RATES) {
			assert.lengthOf(byDistance, DISTANCE_BUCKETS);
			for (const byScore of byDistance) {
				assert.lengthOf(byScore, SCORE_BUCKETS);
				for (const byPhase of byScore) {
					assert.lengthOf(byPhase, PHASE_COUNT);
					for (const rate of byPhase) {
						assert.isTrue(Number.isFinite(rate));
						assert.isAbove(rate, 0);
						assert.isBelow(rate, 1);
					}
				}
			}
		}
	});
});

describe("lookupPassRate", () => {
	const even: Pick<GameSituation, "scoreDiff" | "phase" | "yardsToGoal"> = {
		scoreDiff: 0,
		phase: PHASE_EARLY,
		yardsToGoal: 60,
	};

	test("returns a probability for every down, including out of range", () => {
		for (const down of [0, 1, 2, 3, 4, 5]) {
			const p = lookupPassRate({ down, toGo: 10, ...even });
			assert.isAbove(p, 0);
			assert.isBelow(p, 1);
		}
	});

	test("the last minute of the first half passes more than the rest of it, by how much the bench rows on pass rates hold", () => {
		const spot = { down: 1, toGo: 10, scoreDiff: 0, yardsToGoal: 60 };
		const early = lookupPassRate({ ...spot, phase: PHASE_EARLY });
		const lastMinute = lookupPassRate({ ...spot, phase: PHASE_HALF_END_LAST });
		assert.isAbove(lastMinute, early);
	});

	test("3rd and 10 passes far more than 2nd and 1", () => {
		const thirdAndLong = lookupPassRate({ down: 3, toGo: 10, ...even });
		const secondAndShort = lookupPassRate({ down: 2, toGo: 1, ...even });
		assert.isAbove(thirdAndLong - secondAndShort, 0.4);
	});

	test("trailing late passes more than leading late", () => {
		const late: Pick<GameSituation, "down" | "toGo" | "phase"> = {
			down: 1,
			toGo: 10,
			phase: PHASE_FINAL_MINUTES,
		};
		const trailing = lookupPassRate({
			...late,
			scoreDiff: -7,
			yardsToGoal: 60,
		});
		const leading = lookupPassRate({ ...late, scoreDiff: 7, yardsToGoal: 60 });
		assert.isAbove(trailing - leading, 0.4);
	});

	// nflverse 2023-2025 first down pass rates, all scores and times pooled
	test("matches nflverse near the goal line and at midfield", () => {
		const firstDown: Pick<GameSituation, "down" | "scoreDiff" | "phase"> = {
			down: 1,
			scoreDiff: 0,
			phase: PHASE_EARLY,
		};
		const atOne = lookupPassRate({ ...firstDown, toGo: 1, yardsToGoal: 1 });
		const atSix = lookupPassRate({ ...firstDown, toGo: 6, yardsToGoal: 6 });
		const midfield = lookupPassRate({
			...firstDown,
			toGo: 10,
			yardsToGoal: 50,
		});
		assert.closeTo(atOne, 0.222, 0.1);
		assert.closeTo(atSix, 0.333, 0.1);
		assert.closeTo(midfield, 0.54, 0.1);
		assert.isBelow(atOne, atSix);
		assert.isBelow(atSix, midfield);
	});
});

describe("shiftLogOdds", () => {
	test("leaves p unchanged for a zero shift and keeps ordering", () => {
		assert.closeTo(shiftLogOdds(0.3, 0), 0.3, 1e-9);
		assert.closeTo(shiftLogOdds(0.5, 1), 1 / (1 + Math.exp(-1)), 1e-9);
		assert.isAbove(shiftLogOdds(0.3, 0.25), 0.3);
		assert.isBelow(shiftLogOdds(0.3, 0.25), 0.4);
		assert.isBelow(shiftLogOdds(0.9, -0.25), 0.9);
	});
});
