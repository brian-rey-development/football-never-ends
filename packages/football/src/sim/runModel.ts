import { clamp, type Rng } from "@fne/kernel";
import { logRatio, nanOr } from "./curve.ts";
import { goalClass } from "./goalClasses.ts";
import { sampleQuantile, shiftQuantile } from "./passModel.ts";
import { YARDAGE_FIT } from "../generated/yardageFit.ts";

export type RunInput = {
	yardsToGoal: number;
	runnerRushing: number;
	blocking: number;
	defense: number;
	frontShift?: number;
};

// League averages weighted by carry, measured with the command above NEUTRAL in passModel.ts
export const RUN_NEUTRAL = { runnerRushing: 0.625, matchup: 1.138 };

// The NFL marginals already include field-end truncation, which the game applies again
export const BASELINE_SKILL = 0.075;
export const BLOCKING_WEIGHT = 1.75;
export const RUNNER_WEIGHT = 1;
export const STUFF_SENSITIVITY = 1;
export const BREAKAWAY_SENSITIVITY = 1.5;
export const WITHIN_CLASS_SHIFT = 0.5;
export const GOAL_LINE_SHIFT = 1;

const [STUFFED, NORMAL, BREAKAWAY] = YARDAGE_FIT.run.components;

const MAX_SKILL = 3;
const MAX_RUNNER_RATING = 2;

export const runMatchupTerm = (blocking: number, defense: number) =>
	BLOCKING_WEIGHT * logRatio(blocking / defense, RUN_NEUTRAL.matchup);

export const runSkill = (input: RunInput) => {
	const runner =
		clamp(
			nanOr(input.runnerRushing, RUN_NEUTRAL.runnerRushing),
			0,
			MAX_RUNNER_RATING,
		) - RUN_NEUTRAL.runnerRushing;
	return clamp(
		BASELINE_SKILL +
			(input.frontShift ?? 0) +
			runMatchupTerm(input.blocking, input.defense) +
			RUNNER_WEIGHT * runner,
		-MAX_SKILL,
		MAX_SKILL,
	);
};

export const runClassShares = (skill: number) => {
	const stuffed = STUFFED.share * Math.exp(-STUFF_SENSITIVITY * skill);
	const breakaway = BREAKAWAY.share * Math.exp(BREAKAWAY_SENSITIVITY * skill);
	const total = stuffed + NORMAL.share + breakaway;
	return {
		stuffed: stuffed / total,
		normal: NORMAL.share / total,
		breakaway: breakaway / total,
	};
};

const pickComponent = (skill: number, u: number) => {
	const shares = runClassShares(skill);
	if (u < shares.stuffed) {
		return STUFFED;
	}
	return u < shares.stuffed + shares.normal ? NORMAL : BREAKAWAY;
};

const drawGoalLineYards = (goal: number, skill: number, rand: Rng) => {
	const table = YARDAGE_FIT.run.goal[goal]!;
	const u = shiftQuantile(rand(), GOAL_LINE_SHIFT * skill);
	return Math.round(sampleQuantile(table.quantiles, u));
};

export const drawRunYards = (input: RunInput, rand: Rng = Math.random) => {
	const skill = runSkill(input);
	const goal = goalClass(input.yardsToGoal);
	if (goal !== undefined) {
		return drawGoalLineYards(goal, skill, rand);
	}
	const component = pickComponent(skill, rand());
	const u = shiftQuantile(rand(), WITHIN_CLASS_SHIFT * skill);
	return Math.round(sampleQuantile(component.quantiles, u));
};
