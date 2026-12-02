import { meanOr, makeSeededRandom, populationVariance } from "@fne/kernel";
import { assert, describe, test } from "vitest";
import { getKeep, getPosteriorSd, shrinkToward } from "./shrink.ts";

const mean = (xs: readonly number[]) => meanOr(xs, Number.NaN);
const variance = (xs: readonly number[]) =>
	populationVariance(xs) ?? Number.NaN;

const correlation = (xs: readonly number[], ys: readonly number[]) => {
	const mx = mean(xs);
	const my = mean(ys);
	const covariance = mean(xs.map((x, i) => (x - mx) * (ys[i]! - my)));
	return covariance / Math.sqrt(variance(xs) * variance(ys));
};

const PRIOR = { mean: 45, sd: 10 };
const PLAYERS = 40_000;
const SEED = 20261206;
const TOLERANCE = 0.03;

const gaussian = (random: () => number) =>
	Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

const simulate = (noiseSd: number) => {
	const random = makeSeededRandom(SEED);
	const keep = getKeep(PRIOR, noiseSd ** 2);
	const truths: number[] = [];
	const estimates: number[] = [];
	for (let i = 0; i < PLAYERS; i++) {
		const truth = PRIOR.mean + PRIOR.sd * gaussian(random);
		const reading = truth + noiseSd * gaussian(random);
		truths.push(truth);
		estimates.push(shrinkToward(reading, PRIOR, keep));
	}
	return { truths, estimates, keep };
};

describe("an estimate brought back toward what is known of players", () => {
	test("keeps a reading with no error and loses one that is all error", () => {
		assert.strictEqual(getKeep(PRIOR, 0), 1);
		assert.isBelow(getKeep(PRIOR, 1e9), 1e-6);
		assert.strictEqual(shrinkToward(70, PRIOR, 1), 70);
		assert.strictEqual(shrinkToward(70, PRIOR, 0), PRIOR.mean);
	});

	for (const noiseSd of [3, 6, 10]) {
		test(`leaves an error that does not follow the estimate, at a reading error of ${noiseSd}`, () => {
			const { truths, estimates } = simulate(noiseSd);
			const errors = truths.map((truth, i) => truth - estimates[i]!);
			assert.isAtMost(Math.abs(correlation(errors, estimates)), TOLERANCE);
			assert.isAtMost(Math.abs(mean(errors)), 0.2);
		});

		test(`has the error the posterior sd says, at a reading error of ${noiseSd}`, () => {
			const { truths, estimates, keep } = simulate(noiseSd);
			const errors = truths.map((truth, i) => truth - estimates[i]!);
			const declared = getPosteriorSd(noiseSd ** 2, keep);
			assert.approximately(
				Math.sqrt(variance(errors)),
				declared,
				declared * TOLERANCE,
			);
		});
	}

	test("is never less sure than the players are, and never more sure than the reading", () => {
		for (const noiseSd of [1, 4, 8, 20, 60]) {
			const keep = getKeep(PRIOR, noiseSd ** 2);
			const declared = getPosteriorSd(noiseSd ** 2, keep);
			assert.isAtMost(declared, noiseSd);
			assert.isAtMost(declared, PRIOR.sd);
		}
	});
});
