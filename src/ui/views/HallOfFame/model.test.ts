import { assert, describe, test } from "vitest";
import { tieTo, type Inductee } from "./model.ts";

const inductee = (legacyTid: number, statsTids: number[]) =>
	({ legacyTid, statsTids }) as Inductee;

describe("hall of fame model", () => {
	test("a player's tie to the user's team names the strongest link", () => {
		assert.strictEqual(tieTo(inductee(3, [1, 3]), 3), "Your franchise");
		assert.strictEqual(tieTo(inductee(1, [1, 3]), 3), "Retired with you");
		assert.strictEqual(tieTo(inductee(1, [3, 1]), 3), "Played for you");
		assert.strictEqual(tieTo(inductee(1, [1]), 3), undefined);
	});
});
