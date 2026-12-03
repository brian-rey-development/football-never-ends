import { expect, test } from "vitest";
import type { GameResults } from "./types.ts";
import { shootoutScore } from "./writeGameStats.ts";
import { getSeriesOutcome } from "./updatePlayoffSeries.ts";

const withShootout = (sPts: [number, number]) =>
	({
		team: [{ stat: { sPts: sPts[0] } }, { stat: { sPts: sPts[1] } }],
	}) as unknown as GameResults;

test("an all-star shootout keeps both teams' shootout points", () => {
	expect(shootoutScore(withShootout([3, 2]))).toEqual([3, 2]);
});

test("a game without a shootout has no shootout score", () => {
	const results = { team: [{ stat: {} }, { stat: {} }] };
	expect(shootoutScore(results as unknown as GameResults)).toBeUndefined();
});

const series = (homeWon: number) => ({
	home: { tid: 1, pts: 20, sPts: 4, won: homeWon, seed: 1, cid: 0 },
	away: { tid: 2, pts: 20, sPts: 3, won: 1 - homeWon, seed: 2, cid: 0 },
});

test("a series won by the home side reports the home side's shootout points as the winner's", () => {
	const outcome = getSeriesOutcome(series(1), 1);
	expect(outcome.winnerTid).toBe(1);
	expect([outcome.winnerSPts, outcome.loserSPts]).toEqual([4, 3]);
});

test("a series won by the away side reports the away side's shootout points as the winner's", () => {
	const outcome = getSeriesOutcome(series(0), 1);
	expect(outcome.winnerTid).toBe(2);
	expect([outcome.winnerSPts, outcome.loserSPts]).toEqual([3, 4]);
});
