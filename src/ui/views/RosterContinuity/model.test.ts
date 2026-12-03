import { assert, describe, test } from "vitest";
import { pctText, shareDomain, teamRows } from "./model.ts";

describe("roster continuity model", () => {
	test("seasons become one row per team", () => {
		const rows = teamRows({
			abbrevs: ["A", "B"],
			seasons: [
				[0.9, 0.5],
				[0.7, undefined],
			],
		});
		assert.deepEqual(rows[1], { abbrev: "B", values: [0.5, undefined] });
		assert.deepEqual(teamRows({ abbrevs: ["A"], seasons: [] }), []);
	});

	test("shares print as whole percents and set the scale", () => {
		assert.strictEqual(pctText(0.876), "88%");
		const rows = teamRows({
			abbrevs: ["A", "B"],
			seasons: [
				[0.9, 0.5],
				[0.7, undefined],
			],
		});
		assert.deepEqual(shareDomain(rows), [0.5, 0.9]);
	});
});
