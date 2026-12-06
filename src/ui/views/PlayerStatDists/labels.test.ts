import { assert, describe, test } from "vitest";
import { ratingLabel, statLabel } from "./labels.ts";

describe("distribution labels", () => {
	test("raw record keys and position abilities read as words", () => {
		assert.strictEqual(statLabel("won").label, "Wins");
		assert.strictEqual(ratingLabel("ovrQB"), "QB Overall");
		assert.strictEqual(ratingLabel("pot"), "Potential");
	});
});
