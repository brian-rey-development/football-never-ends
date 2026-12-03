import { assert, describe, test } from "vitest";
import { canonicalCollege, isTopTier, unknownSchools } from "./topTier.ts";

describe("canonicalCollege", () => {
	test("maps draft table spellings to the game's names", () => {
		assert.strictEqual(canonicalCollege("Boston Col."), "Boston College");
		assert.strictEqual(canonicalCollege("Ala-Birmingham"), "UAB");
		assert.strictEqual(canonicalCollege("BYU"), "Brigham Young");
		assert.strictEqual(canonicalCollege("Mississippi"), "Ole Miss");
	});

	test("expands the St. abbreviation", () => {
		assert.strictEqual(canonicalCollege("Ohio St."), "Ohio State");
		assert.strictEqual(
			canonicalCollege("Middle Tenn. St."),
			"Middle Tennessee",
		);
	});

	test("leaves an unknown name as it is", () => {
		assert.strictEqual(canonicalCollege(" Yale "), "Yale");
	});
});

describe("isTopTier", () => {
	test("accepts a top-tier program under either spelling", () => {
		assert.isTrue(isTopTier("Alabama"));
		assert.isTrue(isTopTier("Boston Col."));
	});

	test("rejects a lower-tier program", () => {
		assert.isFalse(isTopTier("North Dakota State"));
	});
});

describe("unknownSchools", () => {
	test("reports a frequent school that is in neither list", () => {
		const counts = new Map([
			["Alabama", 90],
			["North Dakota State", 14],
			["Bostn College", 6],
			["Yale", 4],
		]);
		assert.deepEqual(unknownSchools(counts), ["Bostn College"]);
	});
});
