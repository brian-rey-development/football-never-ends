import { assert, describe, test } from "vitest";
import {
	CHASE_PACE,
	CLOCK_KEEPER_RUNNING_AFTER,
	CLOCK_RUNNING_AFTER,
	FITTED_CHASE_DEFICIT_EDGES,
	FITTED_CHASE_MINUTE_EDGES,
	FITTED_CLOCK_PHASE_EDGES,
	FITTED_TIMEOUT_BUCKET_EDGES,
	TIMEOUT_LAG,
} from "../generated/clockFit.ts";
import {
	BLOWOUT_POINTS,
	CHASE_BUCKETS,
	CHASE_DEFICIT_EDGES,
	CHASE_DEFICITS,
	CHASE_MINUTE_EDGES,
	chaseCell,
	CLOCK_PHASE_EDGES,
	CLOCK_PHASES,
	clockPhase,
	hurryUpApplies,
	isClockKeeper,
	isHurryUp,
	TIMEOUT_BUCKET_EDGES,
	TIMEOUT_BUCKETS,
	TIMEOUT_CELLS,
	TIMEOUT_MAX_LEFT,
	TIMEOUT_SHAPE,
	timeoutCell,
	timeoutIndex,
} from "./clockRules.ts";

const situation = (
	overrides: Partial<Parameters<typeof timeoutCell>[0]> = {},
) => ({
	quarter: 4,
	numPeriods: 4,
	minutesLeft: 1.5,
	quarterMinutes: 15,
	scoreDiff: 0,
	...overrides,
});

describe("timeoutCell", () => {
	test("every cell has its own index and the indexes fill the table", () => {
		const seen = new Set<number>();
		for (const role of [0, 1] as const) {
			for (let period = 0; period < 3; period += 1) {
				for (
					let clockClass = 0;
					clockClass < TIMEOUT_SHAPE.clockClasses;
					clockClass += 1
				) {
					for (let margin = 0; margin < 4; margin += 1) {
						for (let bucket = 0; bucket < TIMEOUT_BUCKETS; bucket += 1) {
							for (let left = 0; left < TIMEOUT_MAX_LEFT; left += 1) {
								seen.add(
									timeoutIndex({
										role,
										period,
										clockClass,
										margin,
										bucket,
										left,
									}),
								);
							}
						}
					}
				}
			}
		}
		assert.strictEqual(seen.size, TIMEOUT_CELLS);
		assert.strictEqual(Math.max(...seen), TIMEOUT_CELLS - 1);
	});

	test("the margin is read from the side that calls the timeout", () => {
		const behind = situation({ scoreDiff: -7 });
		assert.strictEqual(timeoutCell(behind, "offense", "running", 3).margin, 0);
		assert.strictEqual(timeoutCell(behind, "defense", "running", 3).margin, 2);
		assert.strictEqual(
			timeoutCell(situation(), "defense", "running", 3).margin,
			1,
		);
		assert.strictEqual(
			timeoutCell(situation({ scoreDiff: 24 }), "offense", "running", 3).margin,
			3,
		);
	});

	test("the periods are the one before the half, the final one and the rest", () => {
		assert.strictEqual(
			timeoutCell(situation({ quarter: 2 }), "offense", "running", 1).period,
			0,
		);
		assert.strictEqual(
			timeoutCell(situation({ quarter: 4 }), "offense", "running", 1).period,
			1,
		);
		assert.strictEqual(
			timeoutCell(situation({ quarter: 5 }), "offense", "running", 1).period,
			1,
		);
		const early = timeoutCell(
			situation({ quarter: 3, minutesLeft: 1 }),
			"offense",
			"running",
			1,
		);
		assert.strictEqual(early.period, 2);
		assert.strictEqual(early.bucket, 0);
	});

	test("the buckets scale with the quarter length", () => {
		const fifteen = timeoutCell(
			situation({ minutesLeft: 3 }),
			"offense",
			"running",
			1,
		);
		const five = timeoutCell(
			situation({ minutesLeft: 1, quarterMinutes: 5 }),
			"offense",
			"running",
			1,
		);
		assert.strictEqual(fifteen.bucket, five.bucket);
	});

	test("more than three timeouts left count as three", () => {
		assert.strictEqual(
			timeoutCell(situation(), "offense", "running", 5).left,
			2,
		);
		assert.strictEqual(
			timeoutCell(situation(), "offense", "running", 1).left,
			0,
		);
	});
});

describe("clockPhase", () => {
	const phase = (overrides: Parameters<typeof clockPhase>[0]) =>
		clockPhase(overrides);
	const half = { periodEndsWithKickoff: true, quarterMinutes: 15 };

	test("is the early phase in a period that does not end a half, whatever the clock", () => {
		assert.strictEqual(
			phase({
				periodEndsWithKickoff: false,
				quarterMinutes: 15,
				minutesLeft: 1,
			}),
			0,
		);
	});

	test("goes up at five and at two minutes of a 15 minute quarter", () => {
		assert.strictEqual(phase({ ...half, minutesLeft: 5.1 }), 0);
		assert.strictEqual(phase({ ...half, minutesLeft: 4.9 }), 1);
		assert.strictEqual(phase({ ...half, minutesLeft: 2.1 }), 1);
		assert.strictEqual(phase({ ...half, minutesLeft: 1.9 }), 2);
	});

	test("scales the edges with the quarter length", () => {
		assert.strictEqual(
			phase({
				periodEndsWithKickoff: true,
				quarterMinutes: 5,
				minutesLeft: 1.5,
			}),
			1,
		);
		assert.strictEqual(
			phase({
				periodEndsWithKickoff: true,
				quarterMinutes: 30,
				minutesLeft: 9,
			}),
			1,
		);
	});
});

describe("isClockKeeper", () => {
	const keeping = { quarter: 4, numPeriods: 4, scoreDiff: 3 };

	test("is the offense that leads in the final period", () => {
		assert.isTrue(isClockKeeper(keeping));
		assert.isFalse(isClockKeeper({ ...keeping, scoreDiff: 0 }));
		assert.isFalse(isClockKeeper({ ...keeping, scoreDiff: -3 }));
		assert.isFalse(isClockKeeper({ ...keeping, quarter: 3 }));
	});

	test("is not a blowout, where the lead is no longer the offense's concern", () => {
		assert.isFalse(isClockKeeper({ ...keeping, scoreDiff: BLOWOUT_POINTS }));
		assert.isTrue(isClockKeeper({ ...keeping, scoreDiff: BLOWOUT_POINTS - 1 }));
	});
});

describe("isHurryUp", () => {
	const finalQuarter = {
		quarter: 4,
		numPeriods: 4,
		periodEndsWithKickoff: true,
		minutesLeft: 2.5,
		quarterMinutes: 15,
		scoreDiff: -3,
		scrimmage: 30,
	};

	test("uses the window it is given, in minutes of a 15 minute quarter", () => {
		assert.isTrue(isHurryUp(finalQuarter, { half: 3, game: 3 }));
		assert.isFalse(isHurryUp(finalQuarter, { half: 3, game: 2 }));
	});

	test("the half has its own window and needs the ball past midfield", () => {
		const half = { ...finalQuarter, quarter: 2, scrimmage: 60 };
		assert.isTrue(isHurryUp(half, { half: 3, game: 0 }));
		assert.isFalse(isHurryUp(half, { half: 2, game: 3 }));
		assert.isFalse(isHurryUp({ ...half, scrimmage: 30 }, { half: 3, game: 3 }));
	});
});

describe("the clock phase edges", () => {
	const phaseAt = (minutesLeft: number) =>
		clockPhase({
			periodEndsWithKickoff: true,
			quarterMinutes: 15,
			minutesLeft,
		});
	const bucketAt = (minutesLeft: number) =>
		timeoutCell(situation({ minutesLeft }), "offense", "running", 3).bucket;

	test("five and two minutes belong to the later clock phase, since the phase edges are inclusive", () => {
		assert.deepEqual([5.01, 5, 2.01, 2].map(phaseAt), [0, 1, 1, 2]);
	});

	test("five and two minutes belong to the later timeout bucket, like the phases, since the bucket edges are inclusive", () => {
		assert.strictEqual(bucketAt(5), bucketAt(4.99));
		assert.strictEqual(bucketAt(5.01), bucketAt(5) - 1);
		assert.strictEqual(bucketAt(2), bucketAt(1.99));
		assert.strictEqual(bucketAt(2.01), bucketAt(2) - 1);
	});
});

describe("clockFit.ts", () => {
	test("was generated for the edges in clockRules.ts, so moving one without regenerating fails", () => {
		assert.deepEqual(FITTED_CLOCK_PHASE_EDGES, [...CLOCK_PHASE_EDGES]);
		assert.deepEqual(FITTED_TIMEOUT_BUCKET_EDGES, [...TIMEOUT_BUCKET_EDGES]);
		assert.deepEqual(FITTED_CHASE_DEFICIT_EDGES, [...CHASE_DEFICIT_EDGES]);
		assert.deepEqual(FITTED_CHASE_MINUTE_EDGES, [...CHASE_MINUTE_EDGES]);
	});

	test("a leader's run can still go out of bounds in the last phase, so its draw is below 1", () => {
		assert.isBelow(CLOCK_KEEPER_RUNNING_AFTER[CLOCK_PHASES - 1]!, 1);
	});

	test("has one value for each phase in every array", () => {
		for (const draws of Object.values(CLOCK_RUNNING_AFTER)) {
			assert.lengthOf(draws, CLOCK_PHASES);
		}
		assert.lengthOf(CLOCK_KEEPER_RUNNING_AFTER, CLOCK_PHASES);
		assert.lengthOf(TIMEOUT_LAG, CLOCK_PHASES);
	});
});

describe("hurryUpApplies", () => {
	const base = {
		quarter: 4,
		numPeriods: 4,
		periodEndsWithKickoff: true,
		scoreDiff: -3,
		scrimmage: 30,
	};

	test("in the final period it is the team that is behind or tied, wherever the ball is", () => {
		assert.isTrue(hurryUpApplies(base));
		assert.isTrue(hurryUpApplies({ ...base, scoreDiff: 0 }));
		assert.isFalse(hurryUpApplies({ ...base, scoreDiff: 1 }));
	});

	test("before the final period it is either team past midfield in the quarter before the half", () => {
		const half = { ...base, quarter: 2, scoreDiff: 7, scrimmage: 50 };
		assert.isTrue(hurryUpApplies(half));
		assert.isFalse(hurryUpApplies({ ...half, scrimmage: 49 }));
		assert.isFalse(hurryUpApplies({ ...half, periodEndsWithKickoff: false }));
	});
});

describe("chaseCell", () => {
	const chasing = (overrides: Partial<Parameters<typeof chaseCell>[0]> = {}) =>
		chaseCell({
			quarter: 4,
			numPeriods: 4,
			periodEndsWithKickoff: true,
			minutesLeft: 7,
			quarterMinutes: 15,
			scoreDiff: -10,
			scrimmage: 40,
			...overrides,
		});

	test("places the deficit by scores and the clock by the minute edges", () => {
		assert.deepEqual(chasing(), { deficit: 1, bucket: 1 });
		assert.deepEqual(chasing({ scoreDiff: -8, minutesLeft: 12 }), {
			deficit: 0,
			bucket: 0,
		});
		assert.deepEqual(chasing({ scoreDiff: -17, minutesLeft: 4 }), {
			deficit: 2,
			bucket: 4,
		});
	});

	test("scales the minutes with the quarter length", () => {
		assert.deepEqual(chasing({ quarterMinutes: 10, minutesLeft: 3.5 }), {
			deficit: 1,
			bucket: 2,
		});
	});

	test("is undefined for a leader, a tied team, inside the hurry-up window and before the final period", () => {
		assert.isUndefined(chasing({ scoreDiff: 3 }));
		assert.isUndefined(chasing({ scoreDiff: 0 }));
		assert.isUndefined(chasing({ minutesLeft: 2.5 }));
		assert.isUndefined(chasing({ quarter: 3 }));
		assert.isUndefined(chasing({ quarter: 5 }));
	});

	test("the fitted pace has one cell for every deficit and minute bucket", () => {
		assert.lengthOf(CHASE_PACE, CHASE_DEFICITS);
		for (const row of CHASE_PACE) {
			assert.lengthOf(row, CHASE_BUCKETS);
		}
	});
});
