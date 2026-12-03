import { assert, describe, test } from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import { deletable, inPool, MAX_SEASONS_OUT, POOL_MAX_AGE } from "./pool.ts";
import { SEASON, coachOf, tenureOf } from "../testing/coachKit.ts";

describe("inPool", () => {
	test("a coach nobody employed is in the pool, and so is one out of work a short while", () => {
		assert.isTrue(inPool(coachOf(1), SEASON));
		const fired = coachOf(2, {
			tenures: [{ ...tenureOf(3, SEASON - 4, SEASON - 1), endReason: "fired" }],
		});
		assert.isTrue(inPool(fired, SEASON));
	});

	test("a coach in a job, pro or college, is not", () => {
		assert.isFalse(
			inPool(coachOf(1, { tenures: [tenureOf(3, SEASON - 2)] }), SEASON),
		);
		const college = coachOf(2, {
			collegeStints: [
				{ ctid: 1, program: "State", startSeason: SEASON - 2, won: 1, lost: 1 },
			],
		});
		assert.isFalse(inPool(college, SEASON));
	});

	test("a retired coach, an old one and one out too long are not", () => {
		const retired = coachOf(1, {
			tenures: [
				{ ...tenureOf(3, SEASON - 4, SEASON - 1), endReason: "retired" },
			],
		});
		assert.isFalse(inPool(retired, SEASON));
		assert.isFalse(
			inPool(coachOf(2, { born: { year: SEASON - POOL_MAX_AGE - 1 } }), SEASON),
		);
		const stale = coachOf(3, {
			tenures: [
				{
					...tenureOf(3, SEASON - 9, SEASON - MAX_SEASONS_OUT - 1),
					endReason: "fired",
					end: {
						season: SEASON - MAX_SEASONS_OUT - 1,
						phase: PHASE.DRAFT_LOTTERY,
					},
				},
			],
		});
		assert.isFalse(inPool(stale, SEASON));
	});

	test("only a coach nobody ever employed can be deleted", () => {
		assert.isTrue(deletable(coachOf(1)));
		assert.isFalse(
			deletable(coachOf(2, { tenures: [tenureOf(3, SEASON - 2)] })),
		);
	});
});
