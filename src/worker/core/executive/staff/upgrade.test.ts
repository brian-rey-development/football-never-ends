import { assert, describe, test } from "vitest";
import { mean } from "@fne/kernel";
import type { CoachExecutive } from "../../../../common/executiveTypes.ts";
import { COACH_ADDED_KEYS, COACH_KEYS } from "../kernel/coachSpec.ts";
import { coachOf, SEED } from "../testing/coachKit.ts";
import { upgradeCoaches } from "./upgrade.ts";

const OLD_LEVEL = 0.8;

const savedAsVersion1 = (eid: number): CoachExecutive => {
	const coach = coachOf(eid, {}, OLD_LEVEL);
	const traits = Object.fromEntries(
		COACH_KEYS.map((key) => [key, coach.traits[key]]),
	);
	return {
		...coach,
		traits: { ...traits, version: 1 },
	} as unknown as CoachExecutive;
};

const BATCH = Array.from({ length: 40 }, (_, i) => savedAsVersion1(i + 1));

describe("upgradeCoaches", () => {
	test("keeps the old values and draws every new one", () => {
		const [first] = upgradeCoaches(BATCH, SEED);
		assert.strictEqual(first!.traits.version, 2);
		for (const key of COACH_KEYS) {
			assert.strictEqual(first!.traits[key], BATCH[0]!.traits[key], key);
		}
		for (const key of COACH_ADDED_KEYS) {
			assert.isNumber(first!.traits[key], key);
		}
	});

	test("centers what it draws, as a founding batch is", () => {
		const upgraded = upgradeCoaches(BATCH, SEED);
		assert.closeTo(mean(upgraded.map((c) => c.traits.discipline))!, 0.5, 0.005);
	});

	test("leaves an up to date coach alone", () => {
		assert.deepStrictEqual(upgradeCoaches([coachOf(1)], SEED), []);
		assert.deepStrictEqual(
			upgradeCoaches(upgradeCoaches(BATCH, SEED), SEED),
			[],
		);
	});
});
