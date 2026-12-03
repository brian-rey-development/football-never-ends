import { assert, describe, test } from "vitest";
import { draftText, goatText, statusText } from "./model.ts";

describe("most model", () => {
	test("status and draft", () => {
		assert.strictEqual(
			statusText({ hof: false, retiredYear: Infinity }),
			"Active",
		);
		assert.strictEqual(
			statusText({ hof: false, retiredYear: 2030 }),
			"Retired 2030",
		);
		assert.strictEqual(
			draftText({ draft: { year: 2026, round: 0, pick: 0 } } as never),
			"Undrafted 2026",
		);
	});

	test("goat score keeps fewer decimals as it grows", () => {
		assert.strictEqual(goatText(1.23456), "1.235");
		assert.strictEqual(goatText(2_500_000), "2.50e+6");
	});
});
