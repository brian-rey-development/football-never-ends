import { assert, describe, test } from "vitest";
import { SCRAMBLE_CAP, scrambleProbability } from "./dropbackRates.ts";

describe("scrambleProbability", () => {
	test("rises with ovrs.RB but never passes the cap", () => {
		const at = (ovr: number) => scrambleProbability(ovr);
		assert.isBelow(at(30), at(50));
		assert.isBelow(at(50), at(100));
		assert.isAtMost(at(100), SCRAMBLE_CAP);
		assert.isAtMost(at(10000), SCRAMBLE_CAP);
	});

	test("ovrs.RB 30, 50 and 100 sit in the NFL range of QB scramble rates", () => {
		assert.isAbove(scrambleProbability(30), 0.05);
		assert.isBelow(scrambleProbability(30), 0.1);
		assert.isBelow(scrambleProbability(50), 0.15);
		assert.isBelow(scrambleProbability(100), 0.18);
	});

	test("a non-finite or negative rating gives zero", () => {
		assert.strictEqual(scrambleProbability(Number.NaN), 0);
		assert.strictEqual(scrambleProbability(-20), 0);
	});
});
