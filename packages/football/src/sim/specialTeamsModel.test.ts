import { makeSeededRandom } from "@fne/kernel";
import { assert, describe, test } from "vitest";
import { PLAY_FIT } from "../generated/playFit.ts";
import { YARDAGE_FIT } from "../generated/yardageFit.ts";
import { NEUTRAL } from "./passModel.ts";
import {
	drawFieldGoalSeconds,
	drawFumbleReturnYards,
	drawKickoffLanding,
	drawKickoffReturnSeconds,
	drawPuntDistance,
	drawPuntSeconds,
	drawReturnYards,
	drawSackYards,
	fumbleLostRate,
	type FumbleContext,
} from "./specialTeamsModel.ts";

const DRAWS = 100_000;
const Z_LIMIT = 4;
const QUANTILE_SLACK_YARDS = 1;
const CHECKED_QUANTILES = [0.1, 0.5, 0.9, 0.99];

type Table = { readonly label: string; readonly quantiles: readonly number[] };

const probs: readonly number[] = PLAY_FIT.probs;

const draws = (draw: (rand: () => number) => number, seed = 1) => {
	const rand = makeSeededRandom(seed);
	return Array.from({ length: DRAWS }, () => draw(rand));
};

const mean = (values: readonly number[]) =>
	values.reduce((sum, v) => sum + v, 0) / values.length;

const sd = (values: readonly number[]) => {
	const m = mean(values);
	return Math.sqrt(mean(values.map((v) => (v - m) ** 2)));
};

// The mean of the piecewise linear quantile function the draw samples
const tableMean = (quantiles: readonly number[]) =>
	quantiles.slice(1).reduce((sum, q, i) => {
		const width = probs[i + 1]! - probs[i]!;
		return sum + (width * (q + quantiles[i]!)) / 2;
	}, 0);

const quantileAt = (quantiles: readonly number[], p: number) =>
	quantiles[probs.indexOf(p)]!;

const empirical = (values: readonly number[], p: number) =>
	[...values].sort((a, b) => a - b)[Math.floor(p * (values.length - 1))]!;

const assertMatchesTable = (table: Table, values: readonly number[]) => {
	const standardError = sd(values) / Math.sqrt(values.length);
	const roundingSlack = 0.5;
	assert.closeTo(
		mean(values),
		tableMean(table.quantiles),
		Z_LIMIT * standardError + roundingSlack,
		table.label,
	);
	for (const p of CHECKED_QUANTILES) {
		assert.closeTo(
			empirical(values, p),
			quantileAt(table.quantiles, p),
			QUANTILE_SLACK_YARDS,
			`${table.label} at ${p}`,
		);
	}
};

describe("PLAY_FIT", () => {
	test("uses the probability grid of the yardage fit, which the sampler reads", () => {
		assert.deepEqual(probs, YARDAGE_FIT.probs);
	});

	test("every rate is a probability", () => {
		const rates = [
			PLAY_FIT.kickoff.touchbackRate,
			PLAY_FIT.kickoff.onside.recoveryRate,
			...Object.values(PLAY_FIT.fumbleLostRate),
		];
		assert.isTrue(rates.every((r) => r > 0 && r < 1));
	});
});

describe("draws from the fitted tables", () => {
	test("sack yards match the NFL table and never gain", () => {
		const values = draws(drawSackYards);
		assertMatchesTable(PLAY_FIT.sackYards, values);
		assert.isAtMost(Math.max(...values), 0);
	});

	test("punt distance and kickoff landing match their tables", () => {
		assertMatchesTable(PLAY_FIT.puntDistance, draws(drawPuntDistance));
		assertMatchesTable(PLAY_FIT.kickoff.landing, draws(drawKickoffLanding));
	});

	test("a turnover return matches its table, the long tail included", () => {
		const interception = draws((r) => drawReturnYards("interception", r));
		assertMatchesTable(PLAY_FIT.returns.interception, interception);
		const lost = draws((r) => drawFumbleReturnYards(true, r));
		assertMatchesTable(PLAY_FIT.returns.fumbleLost, lost);
	});

	test("an average returner returns kicks as the NFL does, a fast one further", () => {
		const average = {
			speed: NEUTRAL.receiverSpeed,
			rushing: NEUTRAL.receiverRushing,
		};
		const fast = { speed: 0.9, rushing: 0.8 };
		const kickoff = draws((r) => drawReturnYards("kickoff", r, average));
		assertMatchesTable(PLAY_FIT.returns.kickoff, kickoff);
		const punt = draws((r) => drawReturnYards("punt", r, average));
		assertMatchesTable(PLAY_FIT.returns.punt, punt);
		const faster = draws((r) => drawReturnYards("kickoff", r, fast));
		assert.isAbove(mean(faster), mean(kickoff) + 1);
	});

	test("seconds are never negative and grow with the return as fitted", () => {
		const fieldGoal = draws(drawFieldGoalSeconds);
		assert.isAtLeast(Math.min(...fieldGoal), 0);
		const still = mean(draws((r) => drawKickoffReturnSeconds(0, r)));
		const long = mean(draws((r) => drawKickoffReturnSeconds(40, r)));
		assert.closeTo(
			long - still,
			40 * PLAY_FIT.seconds.kickoffReturn.perReturnYard,
			0.05,
		);
		assert.isAbove(mean(draws((r) => drawPuntSeconds(20, r))), still);
	});

	test("the share of fumbles lost follows the context's NFL rate", () => {
		const contexts: FumbleContext[] = ["dropback", "catch", "run", "return"];
		for (const context of contexts) {
			const rate = fumbleLostRate(context);
			const lost = draws((r) => (r() < rate ? 1 : 0));
			const standardError = Math.sqrt((rate * (1 - rate)) / DRAWS);
			assert.closeTo(mean(lost), rate, Z_LIMIT * standardError, context);
		}
		assert.isBelow(fumbleLostRate("dropback"), fumbleLostRate("run"));
	});
});
