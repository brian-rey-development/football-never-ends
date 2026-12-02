import { assert, describe, test } from "vitest";
import { POINTS_PER_POSSESSION } from "./clockRules.ts";
import {
	KNEEL_TIMEOUT_LEAD_LIMIT,
	YARDS_NEEDED_TO_KNEEL,
	canKneelOutClock,
	hasRoomToKneel,
	kneelsToRunOutClock,
	timeoutsCountedOn,
} from "./kneelRules.ts";

describe("kneelsToRunOutClock", () => {
	test("more time on the clock takes more kneels when the defense has no timeouts", () => {
		assert.strictEqual(
			kneelsToRunOutClock({ minutesLeft: 1.5, down: 1, numTimeouts: 0 }),
			3,
		);
		assert.strictEqual(
			kneelsToRunOutClock({ minutesLeft: 1.2, down: 1, numTimeouts: 0 }),
			2,
		);
	});

	test("every timeout the defense calls takes a kneel away from the clock", () => {
		const kneels = (numTimeouts: number) =>
			kneelsToRunOutClock({ minutesLeft: 1.2, down: 1, numTimeouts });
		assert.strictEqual(kneels(0), 2);
		assert.isUndefined(kneels(3));
	});

	test("a later down has fewer kneels left to use", () => {
		assert.isUndefined(
			kneelsToRunOutClock({ minutesLeft: 1.2, down: 3, numTimeouts: 0 }),
		);
	});
});

describe("hasRoomToKneel", () => {
	test("the ball needs room behind it for every kneel, and there is none when the clock cannot be run out", () => {
		const room = YARDS_NEEDED_TO_KNEEL * 2;
		assert.isFalse(hasRoomToKneel({ numKneels: 2, scrimmage: room }));
		assert.isTrue(hasRoomToKneel({ numKneels: 2, scrimmage: room + 1 }));
		assert.isFalse(hasRoomToKneel({ numKneels: undefined, scrimmage: 99 }));
	});
});

describe("KNEEL_TIMEOUT_LEAD_LIMIT", () => {
	test("is the lead of three scores, the first at which a team is more than two possessions ahead", () => {
		const scores = (lead: number) => Math.ceil(lead / POINTS_PER_POSSESSION);
		assert.strictEqual(scores(KNEEL_TIMEOUT_LEAD_LIMIT - 1), 2);
		assert.strictEqual(scores(KNEEL_TIMEOUT_LEAD_LIMIT), 3);
	});
});

describe("timeoutsCountedOn", () => {
	test("counts every timeout the defense has below the limit and none from it", () => {
		const counted = (lead: number) =>
			timeoutsCountedOn({ lead, timeoutsLeft: 3 });
		assert.strictEqual(counted(KNEEL_TIMEOUT_LEAD_LIMIT - 1), 3);
		assert.strictEqual(counted(KNEEL_TIMEOUT_LEAD_LIMIT), 0);
	});

	test("takes another limit when it is given one", () => {
		assert.strictEqual(
			timeoutsCountedOn({ lead: 12, timeoutsLeft: 2, limit: 12 }),
			0,
		);
		assert.strictEqual(
			timeoutsCountedOn({ lead: 11, timeoutsLeft: 2, limit: 12 }),
			2,
		);
	});
});

describe("canKneelOutClock", () => {
	const spot = { minutesLeft: 1.2, down: 1, scrimmage: 50, timeoutsLeft: 3 };

	test("is the same decision as the pieces the sim uses, so a lead below the limit has to get through the defense's timeouts", () => {
		assert.isFalse(
			canKneelOutClock({ ...spot, lead: KNEEL_TIMEOUT_LEAD_LIMIT - 1 }),
		);
		assert.isTrue(
			canKneelOutClock({ ...spot, lead: KNEEL_TIMEOUT_LEAD_LIMIT }),
		);
	});

	test("the ball still needs room for the kneels", () => {
		const lead = KNEEL_TIMEOUT_LEAD_LIMIT;
		assert.isFalse(canKneelOutClock({ ...spot, lead, scrimmage: 6 }));
		assert.isTrue(canKneelOutClock({ ...spot, lead, scrimmage: 7 }));
	});
});
