import { assert, describe, test } from "vitest";
import {
	categoryLabel,
	categoryOf,
	colKey,
	initialSort,
	sideOf,
	tableKey,
	trendOfStat,
	type TeamRow,
	type TeamStatsView,
} from "./model.ts";

const team = (tid: number, pts: number) =>
	({ tid, stats: { pts }, seasonAttrs: { won: 1 } }) as unknown as TeamRow;

describe("team stats model", () => {
	test("opponent tables map back to their team category", () => {
		assert.strictEqual(
			categoryOf("opponentRushingReceiving"),
			"rushingReceiving",
		);
		assert.strictEqual(sideOf("opponentPassing"), "opponent");
		assert.strictEqual(tableKey("passing", "opponent"), "opponentPassing");
		assert.strictEqual(tableKey("passing", "team"), "passing");
		assert.strictEqual(categoryLabel("opponentPassing"), "Passing allowed");
	});

	test("opponent stats reuse the team column", () => {
		assert.strictEqual(colKey("oppPssYds"), "stat:pssYds");
		assert.strictEqual(colKey("pts"), "stat:pts");
	});

	test("a team is better or worse by where its value sits in the best-first league list", () => {
		const teams = [team(0, 20), team(1, 30)];
		const view = {
			teams,
			allStats: { pts: [30, 20] },
		} as unknown as TeamStatsView;
		assert.strictEqual(trendOfStat(view, teams[1]!, "pts"), "better");
		assert.strictEqual(trendOfStat(view, teams[0]!, "pts"), "worse");
		assert.strictEqual(trendOfStat(view, teams[0]!, "none"), "neutral");
	});

	test("a family opens on its lead stat, best first, and falls back to record", () => {
		assert.deepStrictEqual(initialSort("passing", ["pssYds"]), {
			key: "pssYds",
			dir: "desc",
		});
		assert.deepStrictEqual(initialSort("opponentPassing", ["oppPssYds"]), {
			key: "oppPssYds",
			dir: "asc",
		});
		assert.deepStrictEqual(initialSort("passing", ["rusYds"]), {
			key: "won",
			dir: "desc",
		});
	});
});
