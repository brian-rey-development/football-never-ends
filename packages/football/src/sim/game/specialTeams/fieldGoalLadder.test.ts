import { assert, describe, test } from "vitest";
import { baseFieldGoalProb, FIELD_GOAL_LADDER } from "./fieldGoalLadder.ts";

describe("baseFieldGoalProb", () => {
	test("each bound belongs to the next row", () => {
		assert.strictEqual(baseFieldGoalProb(19.9), 0.99);
		assert.strictEqual(baseFieldGoalProb(20), 0.98);
		assert.strictEqual(baseFieldGoalProb(49.5), 0.71);
		assert.strictEqual(baseFieldGoalProb(79.9), 0.000001);
	});

	test("a kick past the last row never goes in", () => {
		assert.strictEqual(baseFieldGoalProb(80), 0);
		assert.strictEqual(baseFieldGoalProb(Number.NaN), 0);
	});

	test("make rates fall as kicks get longer", () => {
		for (const [i, [below, prob]] of FIELD_GOAL_LADDER.entries()) {
			const next = FIELD_GOAL_LADDER[i + 1];
			if (next) {
				assert.isAbove(next[0], below);
				assert.isBelow(next[1], prob);
			}
		}
	});
});
