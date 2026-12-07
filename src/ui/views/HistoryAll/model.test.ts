import { assert, describe, test } from "vitest";
import {
	finalistNote,
	summaryPairs,
	type Finalist,
	type SeasonRow,
} from "./model.ts";

const champ = (tid: number, count: number): Finalist => ({
	missing: false,
	tid,
	seed: 2,
	abbrev: `C${tid}`,
	region: `City${tid}`,
	name: "Team",
	won: 12,
	lost: 5,
	tied: 0,
	otl: 0,
	imgURL: undefined,
	imgURLSmall: undefined,
	count,
});

const season = (year: number, winner: Finalist | undefined): SeasonRow => ({
	season: year,
	champ: winner,
	runnerUp: undefined,
	awards: [],
});

describe("league history model", () => {
	test("a repeat champion says which title it was", () => {
		assert.strictEqual(finalistNote(champ(1, 1)), "12-5, seed 2");
		assert.strictEqual(finalistNote(champ(1, 3)), "12-5, seed 2, 3rd time");
		assert.strictEqual(finalistNote(champ(1, 3), false), "12-5, seed 2");
	});

	test("the summary counts the user's titles and the league's most decorated team", () => {
		const seasons = [
			season(2027, champ(4, 2)),
			season(2026, champ(4, 1)),
			season(2025, champ(1, 1)),
			season(2028, undefined),
		];
		const [mine, most, done] = summaryPairs(seasons, 1);
		assert.strictEqual(mine!.value, "1, last in 2025");
		assert.strictEqual(most!.value, "City4 Team, 2 titles");
		assert.strictEqual(done!.value, 3);
	});
});
