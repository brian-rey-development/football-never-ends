import { assert, describe, test } from "vitest";
import {
	FIRED_TOTAL,
	REBUILD_CUSHION,
	fireThreshold,
	shieldedBySeason,
} from "./patience.ts";
import { NEUTRAL_OWNER_TRAITS } from "../kernel/ownerSpec.ts";

test("a norm owner fires at exactly -1", () => {
	assert.strictEqual(fireThreshold(NEUTRAL_OWNER_TRAITS), FIRED_TOTAL);
});

test("a patient owner gives more rope and a hasty one less", () => {
	const patient = { ...NEUTRAL_OWNER_TRAITS, patience: 0.8 };
	const hasty = { ...NEUTRAL_OWNER_TRAITS, patience: 0.2 };
	assert.isBelow(fireThreshold(patient), FIRED_TOTAL);
	assert.isAbove(fireThreshold(hasty), FIRED_TOTAL);
	assert.closeTo(fireThreshold(patient), -1 - 0.15 * 2, 1e-9);
});

test("an agreed rebuild lowers the line by the cushion and a contend plan does not", () => {
	const owner = { ...NEUTRAL_OWNER_TRAITS, patience: 0.8 };
	assert.closeTo(
		fireThreshold(owner, "rebuild"),
		fireThreshold(owner) - REBUILD_CUSHION,
		1e-9,
	);
	assert.strictEqual(fireThreshold(owner, "contend"), fireThreshold(owner));
	assert.strictEqual(fireThreshold(owner, undefined), fireThreshold(owner));
});

describe("a season that shields the GM", () => {
	const met = [
		{ kind: "wins", target: 9, met: true },
		{ kind: "payroll", target: 190000, met: true },
	] as const;

	test("a playoff spot with every objective met cannot cost the job", () => {
		assert.isTrue(
			shieldedBySeason({ playoffRoundsWon: 0, ownerObjectives: met }),
		);
	});

	test("a missed postseason, a missed objective or no objectives shields nothing", () => {
		assert.isFalse(
			shieldedBySeason({ playoffRoundsWon: -1, ownerObjectives: met }),
		);
		assert.isFalse(
			shieldedBySeason({
				playoffRoundsWon: 2,
				ownerObjectives: [...met, { kind: "profit", target: 20, met: false }],
			}),
		);
		assert.isFalse(shieldedBySeason({ playoffRoundsWon: 2 }));
		assert.isFalse(
			shieldedBySeason({ playoffRoundsWon: 2, ownerObjectives: [] }),
		);
		assert.isFalse(
			shieldedBySeason({
				playoffRoundsWon: 2,
				ownerObjectives: [{ kind: "wins", target: 9 }],
			}),
		);
	});
});
