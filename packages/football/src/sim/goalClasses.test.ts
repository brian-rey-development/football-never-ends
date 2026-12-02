import { assert, describe, test } from "vitest";
import { GOAL_CLASS_LABELS, goalClass } from "./goalClasses.ts";

describe("goalClass", () => {
	test("maps yards to goal onto the five classes", () => {
		const expected: [number, number | undefined][] = [
			[1, 0],
			[2, 1],
			[3, 2],
			[5, 2],
			[6, 3],
			[10, 3],
			[11, 4],
			[20, 4],
			[21, undefined],
			[99, undefined],
		];
		for (const [yards, cls] of expected) {
			assert.strictEqual(goalClass(yards), cls, `${yards} yards`);
		}
	});

	test("has one label per class and no class past the last label", () => {
		assert.strictEqual(goalClass(20), GOAL_CLASS_LABELS.length - 1);
		assert.isUndefined(GOAL_CLASS_LABELS[goalClass(20)! + 1]);
	});
});
