import { assert, describe, test } from "vitest";
import { makeSeededRandom, logistic } from "@fne/kernel";
import {
	NEUTRAL,
	baseCompletionLogit,
	drawAirYards,
	PASS_STATE_BUCKETS,
} from "@fne/football/sim";
import type { StateAttempt } from "./passStateLikelihoods.ts";
import {
	halfPooled,
	halfWithDeficitCells,
	heldOutSeasonZ,
	shareBeyond,
} from "./passStateStability.ts";

const SEASONS = [2021, 2022, 2023];
const PER_SEASON = 700;
const OPEN_FIELD = 60;
const SEED = 31;
const SLOW_TEST_MS = 120_000;
const BIG_Z = 4;
const TYPICAL_SHARE = 0.25;

const season = (year: number, completionShift: number, rand: () => number) =>
	Array.from({ length: PER_SEASON }, (): StateAttempt => {
		const air = drawAirYards(
			{
				down: 2,
				toGo: 8,
				yardsToGoal: OPEN_FIELD,
				qbDeep: NEUTRAL.qbDeep,
				receiverOpen: NEUTRAL.receiverOpen,
			},
			rand,
		);
		return {
			state: 0,
			season: year,
			scoreDiff: 0,
			air,
			down: 2,
			toGo: 8,
			toGoal: OPEN_FIELD,
			complete: rand() < logistic(baseCompletionLogit(air) + completionShift),
			interception: false,
			yac: undefined,
		};
	});

const sample = (shiftOfLast: number) => {
	const rand = makeSeededRandom(SEED);
	return SEASONS.flatMap((year, i) =>
		season(year, i === SEASONS.length - 1 ? shiftOfLast : 0, rand),
	);
};

describe("heldOutSeasonZ", { timeout: SLOW_TEST_MS }, () => {
	test("seasons with one true effect give differences that are a few standard errors at most", () => {
		const zs = heldOutSeasonZ(sample(0), SEASONS);
		assert.isAbove(zs.length, 0);
		assert.isBelow(shareBeyond(zs), TYPICAL_SHARE);
		assert.isBelow(Math.max(...zs.map((z) => Math.abs(z.z))), BIG_Z);
	});

	test("a season whose completion moved by half a logit is far beyond them", () => {
		const zs = heldOutSeasonZ(sample(-0.5), SEASONS).filter(
			(z) => z.name === "completion",
		);
		assert.isAbove(Math.max(...zs.map((z) => Math.abs(z.z))), BIG_Z);
	});
});

describe("the first half with deficit cells", () => {
	const attempt = (state: number, scoreDiff: number): StateAttempt => ({
		state,
		season: 2023,
		scoreDiff,
		air: 5,
		down: 1,
		toGo: 10,
		toGoal: OPEN_FIELD,
		complete: true,
		interception: false,
		yac: undefined,
	});

	test("lays a half pass out like an end of game one by time bucket and deficit, and leaves the end of the game out", () => {
		const attempts = [
			attempt(1, -3),
			attempt(1, -14),
			attempt(1, 0),
			attempt(PASS_STATE_BUCKETS + 2, -3),
		];
		const split = halfWithDeficitCells(attempts);
		assert.deepEqual(
			split.map((a) => a.state),
			[0, 1, 2].map((deficit) => PASS_STATE_BUCKETS + 3 + deficit),
		);
		assert.strictEqual(halfPooled(attempts).length, 3);
	});
});
