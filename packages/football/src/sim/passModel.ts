import { clamp, type Rng, logistic } from "@fne/kernel";
import { finiteOr, interpolate, logRatio, nanOr, odds } from "./curve.ts";
import { goalClass } from "./goalClasses.ts";
import { airYardsClass, yacClass } from "./passClasses.ts";
import { YARDAGE_FIT } from "../generated/yardageFit.ts";

// The shifts a state of the game puts on a pass, see passState.ts: a shift in the log-odds of the air yards quantile and a scale on them, a shift in the log-odds of the completion, a factor on the chance of an interception and a shift in the log-odds of the yards after the catch
export type PassStateEffect = {
	airShift: number;
	airScale: number;
	completionShift: number;
	interceptionMultiplier: number;
	yacShift: number;
};

export const NO_STATE_EFFECT: PassStateEffect = {
	airShift: 0,
	airScale: 1,
	completionShift: 0,
	interceptionMultiplier: 1,
	yacShift: 0,
};

export type PassDepthInput = {
	down: number;
	toGo: number;
	yardsToGoal: number;
	qbDeep: number;
	receiverOpen: number;
	stateShift?: number;
	stateScale?: number;
};

export type CompletionInput = {
	airYds: number;
	yardsToGoal: number;
	qbAccuracy: number;
	qbDeep: number;
	qbVision: number;
	receiverCatching: number;
	receiverOpen: number;
	coverage: number;
	protection: number;
	stateShift?: number;
};

// League averages of the composite ratings the pass model sees, weighted by attempt, measured over 100 seeded leagues of 40 games (standard errors 0.001 to 0.003), with NEUTRAL_LEAGUES=100 NEUTRAL_SEED=1 NEUTRAL_REPORT=1 pnpm exec vitest --run --project football --reporter=verbose neutral, which prints the means to copy here. The same test without the variables recomputes them from 24 leagues and fails when they differ by more than three standard errors
export const NEUTRAL = {
	qbAccuracy: 0.68,
	qbDeep: 0.688,
	qbVision: 0.557,
	receiverCatching: 0.641,
	receiverOpen: 0.613,
	receiverSpeed: 0.53,
	receiverRushing: 0.403,
	coverage: 0.606,
	teamCoverage: 0.604,
	protection: 1.094,
};

export const AIR_SHIFT = { qbDeep: 1.8, receiverOpen: 2.5 };
export const COMPLETION_WEIGHTS = {
	qbAccuracy: 1.3,
	qbDeep: 1.4,
	qbVision: 1.0,
	receiverCatching: 1.0,
	receiverOpen: 1.2,
	coverage: 1.4,
	protection: 1.2,
};
// Powers of a matchup over its league-neutral value that multiply the original sack and interception chances. Those formulas alone let a line or a secondary deliver about half of the margin its team rating weight credits it with, and an average matchup still leaves both chances where they were
export const SACK_PROTECTION_WEIGHT = 0.75;
export const INTERCEPTION_WEIGHTS = { teamCoverage: 1.8, protection: 0.75 };
// A matchup factor stays inside this range, because the log ratio clamps only at +-3, which would let an extreme roster multiply the interception chance by about 2100 and the sack chance by about 9
export const MATCHUP_FACTOR_RANGE = { min: 0.5, max: 2 };
export const MAX_SACK_PROB = 0.5;
export const MAX_INT_PROB = 0.5;
export const AIR_BASELINE_SHIFT = -0.02;
export const YAC_SHIFT = 3;
export const YAC_BASELINE_SHIFT = 0;
// The NFL completion curve is an average over passers, receivers and coverages, and the rating terms spread the game's passes around it the same way, which flattens the curve and moves it. These undo that: the NFL log-odds are stretched by the scale and the baseline removes the mean of the rating terms, both measured by check-completion-spread.ts, so that the average over the game's own passes is the NFL curve
export const COMPLETION_SPREAD_SCALE = 1.056;
export const COMPLETION_BASELINE = 0.045;
// Strong deep arms also throw deeper, so the rating terms double count against the NFL averages the base curve comes from
export const DEEP_THROW_OFFSET = -0.15;
export const DEEP_ARM_SHORT_SHARE = 0.4;
export const DEEP_THROW_START = 5;
export const DEEP_THROW_FULL = 25;
export const MIN_PROB = 0.01;
export const MAX_PROB = 0.97;

const { probs } = YARDAGE_FIT;

const MAX_SHIFT = 6;
const MAX_RATING = 2;

const rating = (x: number, neutral: number) =>
	clamp(nanOr(x, neutral), 0, MAX_RATING);

// A scale above one pulls the draw toward both ends of the table and one below it toward the middle, around the shift
export const shiftQuantile = (u: number, shift: number, scale = 1) => {
	const safeShift = clamp(finiteOr(shift, 0), -MAX_SHIFT, MAX_SHIFT);
	const spread = odds(clamp(finiteOr(u, 0.5), 0, 1)) ** scale;
	const shifted = spread * Math.exp(safeShift);
	return Number.isFinite(shifted) ? shifted / (1 + shifted) : 1;
};

export const sampleQuantile = (values: readonly number[], u: number) => {
	const upper = probs.findIndex((p) => p >= u);
	if (upper <= 0) {
		return values[Math.max(upper, 0)]!;
	}
	const span = probs[upper]! - probs[upper - 1]!;
	const weight = (u - probs[upper - 1]!) / span;
	return values[upper - 1]! * (1 - weight) + values[upper]! * weight;
};

export const airYardsTable = (
	down: number,
	toGo: number,
	yardsToGoal: number,
) => {
	const goal = goalClass(yardsToGoal);
	return goal === undefined
		? YARDAGE_FIT.pass.airYards[airYardsClass(down, toGo)]!
		: YARDAGE_FIT.pass.goalAirYards[goal]!;
};

export const drawAirYards = (
	input: PassDepthInput,
	rand: Rng = Math.random,
) => {
	const shift =
		(input.stateShift ?? 0) +
		AIR_BASELINE_SHIFT +
		AIR_SHIFT.qbDeep * (rating(input.qbDeep, NEUTRAL.qbDeep) - NEUTRAL.qbDeep) +
		AIR_SHIFT.receiverOpen *
			(rating(input.receiverOpen, NEUTRAL.receiverOpen) - NEUTRAL.receiverOpen);
	const table = airYardsTable(input.down, input.toGo, input.yardsToGoal);
	return Math.round(
		sampleQuantile(
			table.quantiles,
			shiftQuantile(rand(), shift, input.stateScale),
		),
	);
};

export const baseCompletionLogit = (airYds: number) => {
	const { knots, rates } = YARDAGE_FIT.pass.completionRate;
	return Math.log(odds(interpolate(knots, rates, airYds)));
};

const deepShare = (airYds: number) =>
	clamp(
		(airYds - DEEP_THROW_START) / (DEEP_THROW_FULL - DEEP_THROW_START),
		0,
		1,
	);

const deepArmShare = (airYds: number) =>
	DEEP_ARM_SHORT_SHARE + (1 - DEEP_ARM_SHORT_SHARE) * deepShare(airYds);

export const goalCompletionShift = (yardsToGoal: number) => {
	const goal = goalClass(yardsToGoal);
	return goal === undefined ? 0 : YARDAGE_FIT.pass.goalCompletionShift[goal]!;
};

// What the NFL curve says before any rating, the part the spread of the rating terms flattens
export const nflCompletionLogit = (
	airYds: number,
	yardsToGoal: number,
	stateShift = 0,
) =>
	stateShift + baseCompletionLogit(airYds) + goalCompletionShift(yardsToGoal);

const ratingTerm = (weight: number, x: number, neutral: number) =>
	weight * (rating(x, neutral) - neutral);

export const completionProbability = (input: CompletionInput) => {
	const w = COMPLETION_WEIGHTS;
	const logOdds =
		COMPLETION_SPREAD_SCALE *
			nflCompletionLogit(input.airYds, input.yardsToGoal, input.stateShift) +
		COMPLETION_BASELINE +
		DEEP_THROW_OFFSET * deepShare(input.airYds) +
		ratingTerm(w.qbAccuracy, input.qbAccuracy, NEUTRAL.qbAccuracy) +
		deepArmShare(input.airYds) *
			ratingTerm(w.qbDeep, input.qbDeep, NEUTRAL.qbDeep) +
		ratingTerm(w.qbVision, input.qbVision, NEUTRAL.qbVision) +
		ratingTerm(
			w.receiverCatching,
			input.receiverCatching,
			NEUTRAL.receiverCatching,
		) +
		ratingTerm(w.receiverOpen, input.receiverOpen, NEUTRAL.receiverOpen) -
		w.coverage * logRatio(input.coverage, NEUTRAL.coverage) +
		w.protection * logRatio(input.protection, NEUTRAL.protection);
	return clamp(finiteOr(logistic(logOdds), MIN_PROB), MIN_PROB, MAX_PROB);
};

const boundFactor = (logFactor: number) =>
	clamp(
		Math.exp(logFactor),
		MATCHUP_FACTOR_RANGE.min,
		MATCHUP_FACTOR_RANGE.max,
	);

export const sackMatchupFactor = (protection: number) =>
	boundFactor(
		-SACK_PROTECTION_WEIGHT * logRatio(protection, NEUTRAL.protection),
	);

export const interceptionMatchupFactor = (
	teamCoverage: number,
	protection: number,
) =>
	boundFactor(
		INTERCEPTION_WEIGHTS.teamCoverage *
			logRatio(teamCoverage, NEUTRAL.teamCoverage) -
			INTERCEPTION_WEIGHTS.protection *
				logRatio(protection, NEUTRAL.protection),
	);

export const interceptionMultiplier = (airYds: number) => {
	const { knots, multipliers } = YARDAGE_FIT.pass.interceptionRelative;
	return interpolate(knots, multipliers, airYds);
};

const receiverSkill = (receiver: { speed: number; rushing: number }) =>
	0.5 *
		(rating(receiver.speed, NEUTRAL.receiverSpeed) - NEUTRAL.receiverSpeed) +
	0.5 *
		(rating(receiver.rushing, NEUTRAL.receiverRushing) -
			NEUTRAL.receiverRushing);

// A runner in the open field, a receiver after the catch or a returner, gains more the faster and better a runner he is
export const openFieldShift = (runner: { speed: number; rushing: number }) =>
	YAC_SHIFT * receiverSkill(runner);

export const yacTable = (airYds: number) =>
	YARDAGE_FIT.pass.yac[yacClass(airYds)]!;

export const drawYardsAfterCatch = (
	airYds: number,
	receiver: { speed: number; rushing: number },
	rand: Rng = Math.random,
	stateShift = 0,
) => {
	const table = yacTable(airYds);
	return Math.round(
		sampleQuantile(
			table.quantiles,
			shiftQuantile(
				rand(),
				stateShift + YAC_BASELINE_SHIFT + openFieldShift(receiver),
			),
		),
	);
};

// Inside the 20 the yards a catch can gain are capped by the goal line, so the total gain of the catch comes from nflverse and the air yards are cut back to fit it
const drawGoalLineCatch = (
	airYds: number,
	goal: number,
	receiver: { speed: number; rushing: number },
	rand: Rng,
	stateShift: number,
) => {
	const table = YARDAGE_FIT.pass.goalPassYards[goal]!;
	const shift = stateShift + YAC_BASELINE_SHIFT + openFieldShift(receiver);
	const total = Math.round(
		sampleQuantile(table.quantiles, shiftQuantile(rand(), shift)),
	);
	const air = Math.min(airYds, total);
	return { airYds: air, yac: total - air };
};

export const drawCatch = (
	airYds: number,
	yardsToGoal: number,
	receiver: { speed: number; rushing: number },
	rand: Rng = Math.random,
	yacShift = 0,
) => {
	const goal = goalClass(yardsToGoal);
	if (goal !== undefined) {
		return drawGoalLineCatch(airYds, goal, receiver, rand, yacShift);
	}
	return {
		airYds,
		yac: drawYardsAfterCatch(airYds, receiver, rand, yacShift),
	};
};
