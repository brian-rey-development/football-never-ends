import { assert, test } from "vitest";
import { awardText } from "./labels.ts";

test("an award is written in sentence case, with the first word capitalized", () => {
	assert.strictEqual(awardText("Player of the Year"), "Player of the year");
	assert.strictEqual(
		awardText("Best Offensive Lineman"),
		"Best offensive lineman",
	);
});

test("the proper names in an award keep their capitals", () => {
	assert.strictEqual(
		awardText("All-America First Team"),
		"All-America first team",
	);
	assert.strictEqual(
		awardText("All-Conference First Team"),
		"All-Conference first team",
	);
});

test("an abbreviation keeps its capitals", () => {
	assert.strictEqual(awardText("Best QB"), "Best QB");
});
