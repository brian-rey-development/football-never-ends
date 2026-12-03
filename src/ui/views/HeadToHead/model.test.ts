import { assert, describe, test } from "vitest";
import { marginOf, summaryItems, type H2HView, type Matchup } from "./model.ts";

const row = (
	abbrev: string,
	won: number,
	lost: number,
	pts: number,
	oppPts: number,
) =>
	({
		tid: 0,
		won,
		lost,
		tied: 0,
		otl: 0,
		pts,
		oppPts,
		winp: won / (won + lost),
		seasonAttrs: { abbrev, region: abbrev, name: "" },
	}) as unknown as Matchup;

describe("head to head model", () => {
	test("margin is per game", () => {
		assert.strictEqual(marginOf(row("A", 1, 1, 40, 30)), 5);
	});

	test("best and toughest need two meetings", () => {
		const teams = [
			row("ONE", 1, 0, 30, 10),
			row("BIG", 3, 1, 100, 80),
			row("BAD", 0, 2, 20, 50),
		];
		const totals = row("ALL", 4, 3, 150, 140) as unknown as H2HView["totals"];
		const [, , best, worst] = summaryItems({ teams, totals });
		assert.strictEqual(best!.value, "BIG");
		assert.strictEqual(worst!.value, "BAD");
	});
});
