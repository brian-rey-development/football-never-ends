import { describe, expect, test } from "vitest";
import { roundsOf, userPicks, withOverall } from "./model.ts";

const USER = 3;

const picks = withOverall(
	[1, 2].flatMap((round) =>
		[0, 1, 2, 3].map((tid, i) => ({
			tid: round === 2 && tid === 0 ? USER : tid,
			originalTid: tid,
			round,
			pick: i + 1,
			season: 2026,
		})),
	),
);

describe("draft order", () => {
	test("numbers picks across rounds", () => {
		expect(picks.map((dp) => dp.overall)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
		expect(roundsOf(picks)).toEqual([1, 2]);
	});

	test("finds the user's picks", () => {
		expect(userPicks(picks, [USER]).map((dp) => dp.overall)).toEqual([4, 5, 8]);
		expect(userPicks(picks, [9])).toEqual([]);
	});
});
