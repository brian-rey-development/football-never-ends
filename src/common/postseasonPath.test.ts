import { describe, expect, test } from "vitest";
import { postseasonPath } from "./postseasonPath.ts";
import type { PlayoffSeries } from "./types/playoffs.ts";

const USER = 1;
const NAMES = ["Wild card", "Divisional", "Conference", "Final"];
const OPTIONS = { names: NAMES, toWin: () => 1 };

const team = (tid: number, seed: number, won = 0) => ({
	tid,
	seed,
	won,
	cid: 0,
});

type Round = PlayoffSeries["series"][number];

const statesOf = (series: Round[]) =>
	postseasonPath(series, USER, OPTIONS)?.rounds.map((round) => round.state);

describe("postseasonPath", () => {
	test("a team outside the bracket has no path", () => {
		const series = [[{ home: team(2, 1), away: team(3, 8) }]];
		expect(postseasonPath(series, USER, OPTIONS)).toBeUndefined();
	});

	test("a top seed with a bye waits for its first opponent", () => {
		const path = postseasonPath([[{ home: team(USER, 1) }]], USER, OPTIONS);
		expect(path?.rounds.map((round) => round.state)).toEqual([
			"bye",
			"ahead",
			"ahead",
			"ahead",
		]);
		expect(path?.seed).toBe(1);
		expect(path?.opponent).toBeUndefined();
	});

	test("the round in progress names the opponent", () => {
		const series = [
			[{ home: team(USER, 2, 1), away: team(5, 7) }],
			[{ home: team(9, 1), away: team(USER, 2) }],
		];
		const path = postseasonPath(series, USER, OPTIONS);
		expect(path?.rounds.map((round) => round.state)).toEqual([
			"won",
			"playing",
			"ahead",
			"ahead",
		]);
		expect(path?.opponent).toEqual({ tid: 9, seed: 1 });
	});

	test("a loss ends the path in the round it came", () => {
		const series = [
			[{ home: team(USER, 3, 1), away: team(4, 6) }],
			[{ home: team(2, 2, 1), away: team(USER, 3) }],
		];
		expect(statesOf(series)).toEqual(["won", "lost", "ahead", "ahead"]);
	});

	test("a champion has won every round", () => {
		const series = NAMES.map((_, round) => [
			{ home: team(USER, 1, 1), away: team(10 + round, 4) },
		]);
		expect(statesOf(series)).toEqual(["won", "won", "won", "won"]);
	});
});
