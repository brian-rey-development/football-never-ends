import { assert, describe, test } from "vitest";
import { draftText, seasonsText, statusText } from "./model.ts";

describe("award records model", () => {
	test("seasons are grouped by team in ranges", () => {
		const years = [
			{ team: "BOS", season: 2026 },
			{ team: "BOS", season: 2027 },
			{ team: "NYC", season: 2030 },
		];
		assert.strictEqual(seasonsText({ years }), "BOS 2026-27; NYC 2030");
	});

	test("draft and status", () => {
		assert.strictEqual(
			draftText({ draft: { round: 0, pick: 0 } } as never),
			"Undrafted",
		);
		assert.strictEqual(
			statusText({ hof: true, retired: true }),
			"Hall of Fame",
		);
		assert.strictEqual(statusText({ hof: false, retired: false }), "Active");
	});
});
