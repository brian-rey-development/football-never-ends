import { logistic } from "@fne/kernel";
import {
	airYardsTable,
	baseCompletionLogit,
	goalCompletionShift,
	interceptionMultiplier,
	yacTable,
	goalClass,
	logit,
	YARDAGE_FIT,
} from "@fne/football/sim";

// The likelihood of one pass under each component of the pass model, given a shift in that component, which is what the state fit maximizes. The sim draws a whole number of air yards and yards after the catch by rounding a quantile, so a value has the mass of the half yard on either side of it.
const MIN_PROBABILITY = 1e-6;
const MAX_PROBABILITY = 1 - MIN_PROBABILITY;
const ROUNDING_HALF_WIDTH = 0.5;

export type StateAttempt = {
	state: number;
	season: number;
	scoreDiff: number;
	air: number;
	down: number;
	toGo: number;
	toGoal: number;
	complete: boolean;
	interception: boolean;
	yac: number | undefined;
};

export const clampProbability = (p: number) =>
	Math.min(MAX_PROBABILITY, Math.max(MIN_PROBABILITY, p));

// The share of a table at or below x, which is the last cumulative probability whose quantile is at most x
const tableCdf = (quantiles: readonly number[], x: number) => {
	const { probs } = YARDAGE_FIT;
	let k = -1;
	for (let i = 0; i < quantiles.length && quantiles[i]! <= x; i += 1) {
		k = i;
	}
	if (k === -1) {
		return 0;
	}
	if (k === quantiles.length - 1) {
		return 1;
	}
	const span = quantiles[k + 1]! - quantiles[k]!;
	const weight = (x - quantiles[k]!) / span;
	return probs[k]! + weight * (probs[k + 1]! - probs[k]!);
};

// The chance of a whole yards value after a log-odds shift of the quantile the sim draws, which rounds the quantile to whole yards
const shiftedMass = (
	quantiles: readonly number[],
	yards: number,
	shift: number,
	scale = 1,
) => {
	const cdf = (x: number) =>
		logistic((logit(clampProbability(tableCdf(quantiles, x))) - shift) / scale);
	return clampProbability(
		cdf(yards + ROUNDING_HALF_WIDTH) - cdf(yards - ROUNDING_HALF_WIDTH),
	);
};

export const airLikelihood = (a: StateAttempt, shift: number, scale = 1) =>
	shiftedMass(
		airYardsTable(a.down, a.toGo, a.toGoal).quantiles,
		a.air,
		shift,
		scale,
	);

// Only a catch in the open field has yards after the catch of its own, inside the 20 the table is of the whole gain and the sim cuts the air yards back to fit it, so the other attempts say nothing about the shift
export const yacLikelihood = (a: StateAttempt, shift: number) => {
	if (!a.complete || a.yac === undefined || goalClass(a.toGoal) !== undefined) {
		return 1;
	}
	return shiftedMass(yacTable(a.air).quantiles, a.yac, shift);
};

const completionBase = (a: StateAttempt) =>
	baseCompletionLogit(a.air) + goalCompletionShift(a.toGoal);

export const completionLikelihood = (a: StateAttempt, shift: number) => {
	const p = clampProbability(logistic(completionBase(a) + shift));
	return a.complete ? p : 1 - p;
};

const interceptionBase = (a: StateAttempt) =>
	YARDAGE_FIT.pass.interceptionRelative.overall * interceptionMultiplier(a.air);

export const interceptionLikelihood = (
	a: StateAttempt,
	logMultiplier: number,
) => {
	const p = clampProbability(interceptionBase(a) * Math.exp(logMultiplier));
	return a.interception ? p : 1 - p;
};
