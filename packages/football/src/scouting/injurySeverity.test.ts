import { assert, test } from "vitest";
import { getInjurySeverity } from "./injurySeverity.ts";

const NUM_GAMES = 17;

test("severity is defined for a season with no games", () => {
	assert.strictEqual(getInjurySeverity(0, 0), "minor");
	assert.strictEqual(getInjurySeverity(5, 0), "significant");
});

test("severity grows with the games out, as a share of the season", () => {
	assert.strictEqual(getInjurySeverity(1, NUM_GAMES), "minor");
	assert.strictEqual(getInjurySeverity(NUM_GAMES * 0.2, NUM_GAMES), "moderate");
	assert.strictEqual(
		getInjurySeverity(NUM_GAMES * 0.6, NUM_GAMES),
		"significant",
	);
});
