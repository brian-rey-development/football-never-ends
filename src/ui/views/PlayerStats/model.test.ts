import { assert, describe, test } from "vitest";
import {
	ageOf,
	leadStat,
	rowKey,
	statText,
	statValue,
	type StatRow,
} from "./model.ts";

const row = {
	pid: 7,
	age: 30,
	born: { year: 1996 },
	stats: { season: 2026, pssYds: 300, qbRec: "2-0" },
} as unknown as StatRow;

describe("player stats model", () => {
	test("a season row gets its age that season, a career row the current age", () => {
		assert.strictEqual(ageOf(row, 2026), 30);
		assert.strictEqual(ageOf(row, "career"), 30);
		assert.strictEqual(ageOf({ ...row, age: 33 }, "career"), 33);
	});

	test("every season list keys rows by player and season", () => {
		assert.strictEqual(rowKey(row, "all"), "7-2026");
		assert.strictEqual(rowKey(row, 2026), "7");
	});

	test("text stats and numbers are read apart", () => {
		assert.strictEqual(statValue(row, "pssYds"), 300);
		assert.isUndefined(statValue(row, "qbRec"));
		assert.strictEqual(statText(row, "qbRec"), "2-0");
	});

	test("unknown categories fall back to approximate value", () => {
		assert.strictEqual(leadStat("passing"), "pssYds");
		assert.strictEqual(leadStat("other"), "av");
	});
});
