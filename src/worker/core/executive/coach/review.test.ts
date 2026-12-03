import { assert, describe, test } from "vitest";
import type { ReviewSeason } from "../owner/jobSecurity.ts";
import {
	coachFireChance,
	coachRetireChance,
	decideCoachExits,
	MAX_COACH_CHANGES,
	NEW_GM_CHANGE,
	RETIRE_AFTER,
	type CoachReview,
} from "./review.ts";

const GAMES = 17;
const MISSED = -1;

const season = (won: number, playoffRoundsWon = MISSED): ReviewSeason => ({
	won,
	lost: GAMES - won,
	tied: 0,
	playoffRoundsWon,
	numPlayoffRounds: 4,
});

const STEADY = [season(10, 0), season(10, 0), season(10, 0)];
const LOSING = [season(3), season(3), season(3)];
// Eight wins three years running leaves a fire chance of about 0.6, so the scaling shows
const MIDDLING = [season(8), season(8), season(8)];

let nextEid = 1;

const review = (overrides: Partial<CoachReview> = {}): CoachReview => ({
	eid: nextEid++,
	age: 50,
	seasons: STEADY,
	fireRoll: 0.99,
	retireRoll: 0.99,
	patience: 0.5,
	rapport: 0.5,
	newGm: false,
	...overrides,
});

describe("coachFireChance", () => {
	test("a steady coach with a normal owner and normal rapport is safe", () => {
		assert.strictEqual(coachFireChance(review()), 0);
	});

	test("a coach with no seasons yet is safe", () => {
		assert.strictEqual(coachFireChance(review({ seasons: [] })), 0);
	});

	test("three losing seasons are likely to cost the job", () => {
		assert.isAbove(coachFireChance(review({ seasons: LOSING })), 0.8);
	});

	test("a patient owner is slower to fire than an impatient one", () => {
		const patient = coachFireChance(
			review({ seasons: MIDDLING, patience: 0.9 }),
		);
		const hasty = coachFireChance(review({ seasons: MIDDLING, patience: 0.1 }));
		assert.isBelow(patient, hasty);
	});

	test("low rapport makes it more likely and high rapport less", () => {
		const low = coachFireChance(review({ seasons: MIDDLING, rapport: 0.1 }));
		const mid = coachFireChance(review({ seasons: MIDDLING }));
		const high = coachFireChance(review({ seasons: MIDDLING, rapport: 0.95 }));
		assert.isAbove(low, mid);
		assert.isBelow(high, mid);
	});

	test("a coach who cannot work with his GM can go even after a fair year", () => {
		assert.isAbove(
			coachFireChance(review({ rapport: 0, seasons: [season(8)] })),
			0,
		);
		assert.strictEqual(
			coachFireChance(review({ rapport: 0, seasons: [season(11, 1)] })),
			0,
		);
	});

	test("a new GM replaces the coach at NEW_GM_CHANGE with neutral rapport", () => {
		assert.closeTo(
			coachFireChance(review({ newGm: true })),
			NEW_GM_CHANGE,
			1e-12,
		);
	});

	test("a new GM is less likely to replace a coach he gets along with", () => {
		const warm = coachFireChance(review({ newGm: true, rapport: 1 }));
		const cold = coachFireChance(review({ newGm: true, rapport: 0 }));
		assert.isBelow(warm, NEW_GM_CHANGE);
		assert.isAbove(cold, NEW_GM_CHANGE);
	});
});

describe("coachRetireChance", () => {
	test("nobody retires before 62", () => {
		assert.strictEqual(coachRetireChance(RETIRE_AFTER - 1), 0);
	});

	test("starts near six percent at 62 and rises each year", () => {
		assert.closeTo(coachRetireChance(RETIRE_AFTER), 0.06, 1e-12);
		assert.isAbove(coachRetireChance(66), coachRetireChance(64));
		assert.strictEqual(coachRetireChance(100), 1);
	});
});

describe("decideCoachExits", () => {
	test("with nothing wrong nobody leaves and every coach has no pressure", () => {
		const reviews = [review(), review(), review()];
		const { exits, pressure } = decideCoachExits(reviews);
		assert.strictEqual(exits.size, 0);
		assert.deepStrictEqual([...pressure.values()], [0, 0, 0]);
	});

	test("fires the coach whose roll falls under his chance", () => {
		const doomed = review({ seasons: LOSING, fireRoll: 0 });
		const safe = review({ seasons: STEADY, fireRoll: 0 });
		const { exits, pressure } = decideCoachExits([doomed, safe]);
		assert.strictEqual(exits.get(doomed.eid), "fired");
		assert.isFalse(exits.has(safe.eid));
		assert.isFalse(pressure.has(doomed.eid));
		assert.strictEqual(pressure.get(safe.eid), 0);
	});

	test("retires a coach past 62 when his roll falls under his chance", () => {
		const old = review({ age: 66, retireRoll: 0.1 });
		const lucky = review({ age: 66, retireRoll: 0.9 });
		const young = review({ age: 55, retireRoll: 0 });
		const { exits, pressure } = decideCoachExits([old, lucky, young]);
		assert.strictEqual(exits.get(old.eid), "retired");
		assert.strictEqual(exits.size, 1);
		assert.isFalse(pressure.has(old.eid));
	});

	test("a fired coach does not also retire", () => {
		const both = review({
			age: 70,
			seasons: LOSING,
			fireRoll: 0,
			retireRoll: 0,
		});
		assert.strictEqual(decideCoachExits([both]).exits.get(both.eid), "fired");
	});

	test("caps the changes in one offseason and keeps the likeliest firings", () => {
		const many = Array.from({ length: 20 }, (_, i) =>
			review({
				seasons: i < 10 ? LOSING : [season(3), season(4), season(3)],
				fireRoll: 0,
			}),
		);
		const { exits } = decideCoachExits(many);
		assert.strictEqual(exits.size, MAX_COACH_CHANGES);
		assert.isTrue([...exits.values()].every((reason) => reason === "fired"));
	});

	test("retirements only take the room firings leave, oldest first", () => {
		const firings = Array.from({ length: MAX_COACH_CHANGES - 2 }, () =>
			review({ seasons: LOSING, fireRoll: 0 }),
		);
		const veterans = [72, 70, 68].map((age) => review({ age, retireRoll: 0 }));
		const { exits } = decideCoachExits([...firings, ...veterans]);
		assert.strictEqual(exits.size, MAX_COACH_CHANGES);
		assert.strictEqual(exits.get(veterans[0]!.eid), "retired");
		assert.strictEqual(exits.get(veterans[1]!.eid), "retired");
		assert.isFalse(exits.has(veterans[2]!.eid));
	});

	test("the same reviews always give the same outcome", () => {
		const reviews = [
			review({ seasons: LOSING, fireRoll: 0.2 }),
			review({ age: 67, retireRoll: 0.2 }),
		];
		assert.deepStrictEqual(
			decideCoachExits(reviews),
			decideCoachExits(reviews),
		);
	});
});
