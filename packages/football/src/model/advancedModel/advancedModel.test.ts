import { describe, expect, test } from "vitest";
import {
	COMPLETION_COEFFICIENTS,
	FIELD_GOAL_COEFFICIENTS,
} from "../../generated/advancedModel.ts";
import { completionFeatures, fieldGoalFeatures } from "./features.ts";
import {
	expectedCompletionProbability,
	fieldGoalProbability,
} from "./index.ts";

const SITUATION = { down: 1, toGo: 10, yardsToGoal: 60 } as const;

describe("completionProbability", () => {
	test("falls as the pass travels farther", () => {
		const ps = [-2, 5, 15, 30].map((airYards) =>
			expectedCompletionProbability({ ...SITUATION, airYards }),
		);
		for (let i = 1; i < ps.length; i += 1) {
			expect(ps[i]).toBeLessThan(ps[i - 1]!);
		}
	});

	test("has one feature per coefficient", () => {
		expect(completionFeatures({ ...SITUATION, airYards: 8 }).length).toBe(
			COMPLETION_COEFFICIENTS.length,
		);
	});
});

describe("fieldGoalProbability", () => {
	test("falls with distance and stays a probability", () => {
		const ps = [25, 40, 55].map(fieldGoalProbability);
		for (const [i, p] of ps.entries()) {
			expect(p).toBeGreaterThan(0);
			expect(p).toBeLessThan(1);
			if (i > 0) {
				expect(p).toBeLessThan(ps[i - 1]!);
			}
		}
	});

	test("never rises past the longest NFL tries", () => {
		expect(fieldGoalProbability(80)).toBeLessThanOrEqual(
			fieldGoalProbability(65),
		);
	});

	test("has one feature per coefficient", () => {
		expect(fieldGoalFeatures(40).length).toBe(FIELD_GOAL_COEFFICIENTS.length);
	});
});
