import { assert, describe, test } from "vitest";
import { rankTrend } from "@fne/ui";
import { rangeLabel } from "@fne/football";
import { factsOf, type RankingsView } from "./model.ts";

const team = (tid: number, rank: number, ovr: number) => ({
	tid,
	seasonAttrs: { region: `City${tid}`, name: "Team", won: 2, lost: 0, tied: 0 },
	powerRankings: { rank, ovr, ovrRange: [ovr - 5, ovr + 5] },
});

describe("power rankings model", () => {
	test("only the top and bottom of a unit carry a color", () => {
		assert.strictEqual(rankTrend(1, 32), "better");
		assert.strictEqual(rankTrend(5, 32), "better");
		assert.strictEqual(rankTrend(16, 32), "neutral");
		assert.strictEqual(rankTrend(28, 32), "worse");
	});

	test("the facts place the user's team by ranking and by rating", () => {
		const view = {
			teams: [team(0, 1, 70), team(1, 2, 80), team(2, 3, 60)],
			teamOddsAvailable: false,
		} as unknown as RankingsView;
		const [rank, rating] = factsOf(view, 2);
		assert.strictEqual(rank!.value, "3rd of 3");
		assert.strictEqual(
			rating!.value,
			`${rangeLabel({ lo: 55, hi: 65 })}, 3rd of 3`,
		);
		assert.lengthOf(factsOf(view, 2), 2);
	});
});
