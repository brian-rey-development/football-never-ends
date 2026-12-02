import { makeSeededRandom } from "@fne/kernel";
import { assert, describe, test } from "vitest";
import { resolvePass, type PassOutcomeInput } from "./passOutcome.ts";

const DRAWS = 20000;
const SEED = 4242;
const RECEIVER = { speed: 0.5, rushing: 0.5 };

const input = (overrides: Partial<PassOutcomeInput>): PassOutcomeInput => ({
	airYds: 8,
	yardsToGoal: 60,
	interceptionProbability: 0.03,
	completionProbability: 0.65,
	receiver: RECEIVER,
	...overrides,
});

const outcomes = (overrides: Partial<PassOutcomeInput>) => {
	const rand = makeSeededRandom(SEED);
	return Array.from({ length: DRAWS }, () =>
		resolvePass(input(overrides), rand),
	);
};

const share = (list: readonly boolean[]) =>
	list.filter(Boolean).length / list.length;

describe("resolvePass", () => {
	test("interceptions and completions never overlap", () => {
		for (const o of outcomes({ interceptionProbability: 0.2 })) {
			assert.isFalse(o.interception && o.complete);
			if (!o.complete) {
				assert.strictEqual(o.yac, 0);
			}
		}
	});

	test("interceptions happen at the stated rate", () => {
		const rate = share(
			outcomes({ interceptionProbability: 0.1 }).map((o) => o.interception),
		);
		assert.closeTo(rate, 0.1, 0.01);
	});

	test("the completion rate stays at the stated probability whatever the interception rate", () => {
		for (const pInt of [0, 0.05, 0.2]) {
			const rate = share(
				outcomes({
					interceptionProbability: pInt,
					completionProbability: 0.6,
				}).map((o) => o.complete),
			);
			assert.closeTo(rate, 0.6, 0.015, `interception ${pInt}`);
		}
	});

	test("a certain interception beats a certain completion", () => {
		const all = outcomes({
			interceptionProbability: 1,
			completionProbability: 1,
		});
		assert.isTrue(all.every((o) => o.interception && !o.complete));
	});

	test("probabilities that cannot be completed by interception stay bounded", () => {
		const all = outcomes({
			interceptionProbability: 0.9,
			completionProbability: 0.95,
		});
		assert.isTrue(all.every((o) => Number.isFinite(o.yac)));
	});

	test("non-finite probabilities act as zero", () => {
		const all = outcomes({
			interceptionProbability: Number.NaN,
			completionProbability: Number.NaN,
		});
		assert.isTrue(all.every((o) => !o.interception && !o.complete));
	});

	test("a catch one yard from the goal line cannot gain more than a yard", () => {
		const caught = outcomes({
			yardsToGoal: 1,
			airYds: 12,
			completionProbability: 0.9,
		}).filter((o) => o.complete);
		assert.isAbove(caught.length, 1000);
		for (const o of caught) {
			assert.isAtMost(o.airYds + o.yac, 1);
			assert.isAtMost(o.airYds, 1);
		}
	});

	test("a catch inside the red zone never reaches past the goal line", () => {
		for (const yardsToGoal of [2, 5, 10, 20]) {
			const caught = outcomes({ yardsToGoal, airYds: 40 }).filter(
				(o) => o.complete,
			);
			for (const o of caught) {
				assert.isAtMost(o.airYds + o.yac, yardsToGoal);
			}
		}
	});

	test("open-field catches keep the requested air yards", () => {
		const caught = outcomes({ yardsToGoal: 60, airYds: 14 }).filter(
			(o) => o.complete,
		);
		assert.isTrue(caught.every((o) => o.airYds === 14));
	});

	test("the same seed gives the same outcomes", () => {
		assert.deepEqual(outcomes({}).slice(0, 50), outcomes({}).slice(0, 50));
	});
});
