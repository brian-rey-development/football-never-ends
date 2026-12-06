import { assert, describe, test } from "vitest";
import { completionFacts, levelCount, type Achievement } from "./model.ts";

const make = (category: string, normal: number, hard: number, insane: number) =>
	({
		category,
		slug: `${category}${normal}${hard}${insane}`,
		normal,
		hard,
		insane,
	}) as Achievement;

describe("achievements model", () => {
	test("a harder level counts toward every easier one", () => {
		const items = completionFacts([
			make("Season", 0, 0, 1),
			make("Season", 2, 0, 0),
			make("Season", 0, 0, 0),
		]);
		assert.deepEqual(
			items.map((item) => item.value),
			["2 of 3, 67% complete", "1 of 3, 33% complete", "1 of 3, 33% complete"],
		);
	});

	test("unearned levels stay blank", () => {
		assert.strictEqual(levelCount(make("Season", 0, 3, 0), "normal"), "");
		assert.strictEqual(levelCount(make("Season", 0, 3, 0), "hard"), 3);
	});
});
