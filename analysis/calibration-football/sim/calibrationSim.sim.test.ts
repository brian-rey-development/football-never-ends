import { makeSeededRandom } from "@fne/kernel";
import { afterAll, assert, describe, test } from "vitest";
import g from "../../../src/worker/util/g.ts";
import { simulate } from "./calibrationSim.ts";

const GAMES = 3;
const SEED = 99;
const TEST_TIMEOUT_MS = 60 * 1000;

const originalRandom = Math.random;

const run = async (seed: number) => {
	Math.random = makeSeededRandom(seed);
	const data = await simulate(GAMES);
	return JSON.stringify({
		plays: data.plays,
		games: data.games,
		fourthDowns: data.fourthDowns,
		twoPoints: data.twoPoints,
	});
};

const AGING_GAMES = 350;

describe("simulate", () => {
	afterAll(() => {
		Math.random = originalRandom;
		g.setWithoutSavingToDB("godMode", false);
	});

	test(
		"the same seed gives the same plays and scores",
		{ timeout: TEST_TIMEOUT_MS },
		async () => {
			const first = await run(SEED);
			const second = await run(SEED);
			assert.isAbove(first.length, 1000);
			assert.strictEqual(first, second);
		},
	);

	test(
		"a different seed gives different plays",
		{ timeout: TEST_TIMEOUT_MS },
		async () => {
			assert.notStrictEqual(await run(SEED), await run(SEED + 1));
		},
	);

	test(
		"players are recorded once per block with the ratings they had in it",
		{ timeout: TEST_TIMEOUT_MS },
		async () => {
			Math.random = makeSeededRandom(SEED);
			const { ratings } = await simulate(AGING_GAMES);
			const keys = [...ratings.keys()];
			const inBlock = (block: number) =>
				keys.filter((k) => k.endsWith(`@${block}`));
			assert.isAbove(inBlock(0).length, 0);
			assert.isAbove(inBlock(1).length, 0, "developTeam never ran");
			const aged = inBlock(0).filter((k) => {
				const later = ratings.get(k.replace(/@0$/, "@1"));
				return later !== undefined && later.ovr !== ratings.get(k)!.ovr;
			});
			assert.isAbove(aged.length, 0);
		},
	);
});
