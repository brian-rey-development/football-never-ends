import { assert, describe, test } from "vitest";
import { emptyResult, mergeSlices } from "./merge.ts";
import type { SliceResult } from "./protocol.ts";

const slice = (tag: string, plays: number): SliceResult => ({
	...emptyResult(),
	gameIds: [`${tag}:0`],
	nullifiedSnaps: plays,
	plays: Array.from({ length: plays }, (_, i) => ({
		down: 1,
		toGo: 10,
		kind: "run" as const,
		intendedYds: undefined,
		complete: false,
		interception: false,
		yds: i,
		yardsToGoal: 75,
		quarter: 1,
		minutesLeft: 15,
		scoreDiff: 0,
		td: false,
		drive: `${tag}:d`,
		period: 0,
		passerId: undefined,
		rusherId: undefined,
		targetId: undefined,
		teamGame: `${tag}:g`,
		team: `${tag}:t`,
	})),
	ratings: new Map([[`${tag}:p@0`, { ovr: 1, tha: 2, rbOvr: 3, rushing: 4 }]]),
});

describe("mergeSlices", () => {
	test("adds the counts and keeps the slices in the order given", () => {
		const merged = mergeSlices([slice("a", 2), slice("b", 3)]);
		assert.strictEqual(merged.plays.length, 5);
		assert.strictEqual(merged.nullifiedSnaps, 5);
		assert.deepStrictEqual(merged.gameIds, ["a:0", "b:0"]);
		assert.deepStrictEqual(
			merged.plays.map((p) => p.team),
			["a:t", "a:t", "b:t", "b:t", "b:t"],
		);
	});

	test("keeps every slice's players, which are keyed by the slice", () => {
		const merged = mergeSlices([slice("a", 1), slice("b", 1)]);
		assert.deepStrictEqual([...merged.ratings.keys()], ["a:p@0", "b:p@0"]);
	});

	test("merging nothing is an empty result", () => {
		assert.deepStrictEqual(mergeSlices([]), emptyResult());
	});
});
