import { assert, describe, test } from "vitest";
import {
	GAMES_PER_SLICE,
	PODS_PER_LEAGUE,
	planSlices,
	rosterSetsFor,
} from "./slicePlan.ts";

describe("planSlices", () => {
	test("the slices add up to the games asked for, the last one taking what is left", () => {
		const plan = planSlices({ games: 400, seed: 1 });
		assert.strictEqual(
			plan.reduce((sum, s) => sum + s.games, 0),
			400,
		);
		assert.strictEqual(plan.length, Math.ceil(400 / GAMES_PER_SLICE));
		assert.strictEqual(plan.at(-1)?.games, 400 - GAMES_PER_SLICE * 3);
	});

	test("a slice depends on its index and the seed, not on how many games the run has", () => {
		const short = planSlices({ games: 200, seed: 7 });
		const long = planSlices({ games: 2000, seed: 7 });
		assert.deepStrictEqual(short[0], long[0]);
		assert.deepStrictEqual(short[1]?.seed, long[1]?.seed);
	});

	test("slices have their own seeds and the seed of the run changes all of them", () => {
		const plan = planSlices({ games: 2000, seed: 1 });
		assert.strictEqual(new Set(plan.map((s) => s.seed)).size, plan.length);
		const other = planSlices({ games: 2000, seed: 2 });
		assert.isFalse(plan.some((s, i) => s.seed === other[i]?.seed));
	});

	test("pods of one league never share a team, and the next league starts again", () => {
		const plan = planSlices({ games: 2000, seed: 1 });
		const first = plan.slice(0, PODS_PER_LEAGUE);
		const tids = first.flatMap((s) => s.podTids);
		assert.strictEqual(new Set(tids).size, tids.length);
		assert.deepStrictEqual(plan[PODS_PER_LEAGUE]?.podTids, plan[0]?.podTids);
		assert.deepStrictEqual(rosterSetsFor(plan), [0, 1, 2]);
	});

	test("a smaller slice size gives more slices of the same games", () => {
		const plan = planSlices({ games: 16, seed: 1, gamesPerSlice: 4 });
		assert.strictEqual(plan.length, 4);
		assert.isTrue(plan.every((s) => s.games === 4));
	});

	test("zero or fractional games are an error", () => {
		assert.throws(() => planSlices({ games: 0, seed: 1 }), /positive integer/);
		assert.throws(
			() => planSlices({ games: 1.5, seed: 1 }),
			/positive integer/,
		);
	});
});
