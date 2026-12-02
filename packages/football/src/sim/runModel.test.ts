import { makeSeededRandom, meanOr } from "@fne/kernel";
import { assert, describe, test } from "vitest";
import {
	RUN_NEUTRAL,
	drawRunYards,
	runClassShares,
	runSkill,
	type RunInput,
} from "./runModel.ts";
import { runClass } from "./runClasses.ts";
import { YARDAGE_FIT } from "../generated/yardageFit.ts";

const mean = (xs: readonly number[]) => meanOr(xs, Number.NaN);

const DRAWS = 20000;
const SEED = 987;
const OPEN_FIELD = 60;
const AVERAGE_RUN: RunInput = {
	yardsToGoal: OPEN_FIELD,
	runnerRushing: RUN_NEUTRAL.runnerRushing,
	blocking: RUN_NEUTRAL.matchup,
	defense: 1,
};

const draws = (input: RunInput) => {
	const rand = makeSeededRandom(SEED);
	return Array.from({ length: DRAWS }, () => drawRunYards(input, rand));
};

describe("runClassShares", () => {
	test("shares always sum to one", () => {
		for (const skill of [-1, 0, 0.4, 2]) {
			const s = runClassShares(skill);
			assert.approximately(s.stuffed + s.normal + s.breakaway, 1, 1e-9);
		}
	});

	test("a stronger matchup trades stuffed runs for breakaways", () => {
		const weak = runClassShares(-0.3);
		const strong = runClassShares(0.3);
		assert.isBelow(strong.stuffed, weak.stuffed);
		assert.isAbove(strong.breakaway, weak.breakaway);
	});
});

describe("drawRunYards", () => {
	test("draws stay in a realistic range and include breakaways", () => {
		const yards = draws(AVERAGE_RUN);
		assert.isAtLeast(Math.min(...yards), -40);
		assert.isAtMost(Math.max(...yards), 100);
		assert.isAbove(Math.max(...yards), 30);
	});

	test("average ratings give the open-field NFL mean and class mix", () => {
		const yards = draws(AVERAGE_RUN);
		const tableMean = YARDAGE_FIT.run.components.reduce(
			(sum, c) =>
				sum +
				(c.share * c.quantiles.reduce<number>((a, b) => a + b, 0)) /
					c.quantiles.length,
			0,
		);
		assert.approximately(mean(yards), tableMean, 0.4);
		const stuffed = yards.filter((y) => runClass(y) === 0).length / DRAWS;
		assert.approximately(stuffed, YARDAGE_FIT.run.components[0]!.share, 0.03);
	});

	test("a better runner gains more per carry", () => {
		const slow = mean(draws({ ...AVERAGE_RUN, runnerRushing: 0.4 }));
		const fast = mean(draws({ ...AVERAGE_RUN, runnerRushing: 0.8 }));
		assert.isAbove(fast, slow);
	});

	test("better blocking against a weaker run defense gains more", () => {
		const bad = mean(draws({ ...AVERAGE_RUN, blocking: 0.8, defense: 1.3 }));
		const good = mean(draws({ ...AVERAGE_RUN, blocking: 1.5, defense: 0.8 }));
		assert.isAbove(good, bad);
	});
});

describe("runSkill", () => {
	test("rises with runner rating and blocking, falls with run defense", () => {
		const base = runSkill(AVERAGE_RUN);
		assert.isAbove(runSkill({ ...AVERAGE_RUN, runnerRushing: 0.8 }), base);
		assert.isAbove(
			runSkill({ ...AVERAGE_RUN, blocking: AVERAGE_RUN.blocking * 1.2 }),
			base,
		);
		assert.isBelow(
			runSkill({ ...AVERAGE_RUN, defense: AVERAGE_RUN.defense * 1.2 }),
			base,
		);
	});
});

describe("goal-line carries", () => {
	const nearGoal = (yardsToGoal: number) =>
		Array.from({ length: DRAWS }, (_, i) =>
			drawRunYards({ ...AVERAGE_RUN, yardsToGoal }, makeSeededRandom(SEED + i)),
		);

	test("a carry from the 1 cannot gain more than a yard", () => {
		assert.isAtMost(Math.max(...nearGoal(1)), 1);
	});

	test("short carries from the 2, 5 and 10 never pass the goal line", () => {
		for (const yardsToGoal of [2, 5, 10]) {
			assert.isAtMost(Math.max(...nearGoal(yardsToGoal)), yardsToGoal);
		}
	});

	test("the touchdown share rises as the ball gets closer to the goal", () => {
		const rate = (yardsToGoal: number) =>
			nearGoal(yardsToGoal).filter((yds) => yds >= yardsToGoal).length / DRAWS;
		assert.isAbove(rate(1), rate(3));
		assert.isAbove(rate(3), rate(8));
	});
});

describe("non-finite and extreme composites", () => {
	test("zero, NaN and infinite inputs give a finite skill and finite yards", () => {
		for (const value of [0, Number.NaN, Infinity, -Infinity]) {
			const input = {
				...AVERAGE_RUN,
				runnerRushing: value,
				blocking: value,
				defense: value,
			};
			assert.isTrue(Number.isFinite(runSkill(input)), `skill ${value}`);
			const yds = drawRunYards(input, makeSeededRandom(SEED));
			assert.isTrue(Number.isFinite(yds), `yards ${value}`);
		}
	});

	test("zero run defense gives a bounded skill, not infinity", () => {
		const skill = runSkill({ ...AVERAGE_RUN, defense: 0 });
		assert.isTrue(Number.isFinite(skill));
		assert.isAbove(skill, runSkill(AVERAGE_RUN));
	});

	test("zero blocking gives a bounded skill, not minus infinity", () => {
		const skill = runSkill({ ...AVERAGE_RUN, blocking: 0 });
		assert.isTrue(Number.isFinite(skill));
		assert.isBelow(skill, runSkill(AVERAGE_RUN));
	});
});
