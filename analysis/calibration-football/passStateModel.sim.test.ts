import { assert, describe, test } from "vitest";
import { makeSeededRandom, logistic } from "@fne/kernel";
import {
	AIR_BASELINE_SHIFT,
	NEUTRAL,
	baseCompletionLogit,
	drawAirYards,
	drawYardsAfterCatch,
	interceptionMultiplier,
	YARDAGE_FIT,
} from "@fne/football/sim";
import {
	fitStates,
	heldOutLogLikelihood,
	type Strength,
} from "./passStateModel.ts";
import type { StateAttempt } from "./passStateLikelihoods.ts";

const SEED = 4242;
const ATTEMPTS = 3000;
const SLOW_TEST_MS = 120_000;
const CELL = 4;
const SE_MULTIPLE = 3.5;
const OPEN_FIELD = 60;
const NO_PULL: Strength = {
	air: 0,
	airScale: 0,
	completion: 0,
	interception: 0,
	yac: 0,
};
const HEAVY_PULL: Strength = {
	air: 1e6,
	airScale: 1e6,
	completion: 1e6,
	interception: 1e6,
	yac: 1e6,
};
const TRUE_EFFECT = {
	airShift: 0.6,
	airScale: 0.9,
	completionShift: -0.4,
	interceptionMultiplier: 1.6,
	yacShift: -0.3,
};

const NEUTRAL_RECEIVER = {
	speed: NEUTRAL.receiverSpeed,
	rushing: NEUTRAL.receiverRushing,
};

const draw = (rand: () => number): StateAttempt => {
	const down = 1 + Math.floor(rand() * 3);
	const toGo = 1 + Math.floor(rand() * 15);
	const air = drawAirYards(
		{
			down,
			toGo,
			yardsToGoal: OPEN_FIELD,
			qbDeep: NEUTRAL.qbDeep,
			receiverOpen: NEUTRAL.receiverOpen,
			stateShift: TRUE_EFFECT.airShift,
			stateScale: TRUE_EFFECT.airScale,
		},
		rand,
	);
	const complete =
		rand() < logistic(baseCompletionLogit(air) + TRUE_EFFECT.completionShift);
	const pInterception =
		YARDAGE_FIT.pass.interceptionRelative.overall *
		interceptionMultiplier(air) *
		TRUE_EFFECT.interceptionMultiplier;
	return {
		state: CELL,
		season: 2023,
		scoreDiff: 0,
		air,
		down,
		toGo,
		toGoal: OPEN_FIELD,
		complete,
		interception: rand() < pInterception,
		yac: complete
			? drawYardsAfterCatch(air, NEUTRAL_RECEIVER, rand, TRUE_EFFECT.yacShift)
			: undefined,
	};
};

const sample = (seed: number) => {
	const rand = makeSeededRandom(seed);
	return Array.from({ length: ATTEMPTS }, () => draw(rand));
};

const fitted = (attempts: readonly StateAttempt[], strength: Strength) =>
	fitStates(attempts, strength)[CELL]!;

const assertWithin = (estimate: number, truth: number, se: number) =>
	assert.isAtMost(Math.abs(estimate - truth), SE_MULTIPLE * se);

describe("fitStates", { timeout: SLOW_TEST_MS }, () => {
	const attempts = sample(SEED);

	test("with no pull it recovers the effect the sim draws with, within its standard errors", () => {
		const cell = fitted(attempts, NO_PULL);
		assert.strictEqual(cell.n, ATTEMPTS);
		assertWithin(
			cell.airShift,
			TRUE_EFFECT.airShift + AIR_BASELINE_SHIFT,
			cell.airShiftSe,
		);
		assertWithin(
			Math.log(cell.airScale),
			Math.log(TRUE_EFFECT.airScale),
			cell.airLogScaleSe,
		);
		assertWithin(
			cell.completionShift,
			TRUE_EFFECT.completionShift,
			cell.completionShiftSe,
		);
		assertWithin(
			Math.log(cell.interceptionMultiplier),
			Math.log(TRUE_EFFECT.interceptionMultiplier),
			cell.interceptionLogSe,
		);
		assertWithin(cell.yacShift, TRUE_EFFECT.yacShift, cell.yacShiftSe);
	});

	test("a very strong pull keeps the cell at the parent, which is no effect", () => {
		const cell = fitted(attempts, HEAVY_PULL);
		assert.isBelow(Math.abs(cell.airShift), 0.01);
		assert.isBelow(Math.abs(cell.completionShift), 0.01);
		assert.isBelow(Math.abs(cell.yacShift), 0.01);
		assert.closeTo(cell.airScale, 1, 0.01);
		assert.closeTo(cell.interceptionMultiplier, 1, 0.01);
	});

	test("a moderate pull lands between no effect and the unpulled estimate", () => {
		const free = fitted(attempts, NO_PULL).completionShift;
		const pulled = fitted(attempts, {
			...NO_PULL,
			completion: 3000,
		}).completionShift;
		assert.isBelow(Math.abs(pulled), Math.abs(free));
		assert.isAbove(Math.abs(pulled), 0);
	});

	test("a cell without attempts takes the estimate of its parent", () => {
		const cells = fitStates(attempts, NO_PULL);
		assert.strictEqual(cells[0]!.n, 0);
		assert.strictEqual(cells[0]!.airShift, 0);
		assert.strictEqual(cells[0]!.interceptionMultiplier, 1);
	});
});

describe("heldOutLogLikelihood", { timeout: SLOW_TEST_MS }, () => {
	const train = sample(SEED);
	const test2 = sample(SEED + 1);

	test("a fit on attempts that carry the effect beats no effect on others that carry it too", () => {
		for (const name of ["airScale", "completion"] as const) {
			const fit = heldOutLogLikelihood(name, train, test2, NO_PULL);
			const none = heldOutLogLikelihood(name, train, test2, HEAVY_PULL);
			assert.isAbove(fit, none, name);
		}
	});
});
