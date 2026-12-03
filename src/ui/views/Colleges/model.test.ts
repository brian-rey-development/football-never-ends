import { assert, describe, test } from "vitest";
import { groupName, perPlayer } from "./model.ts";

describe("group lists model", () => {
	test("undrafted reads as a word, per player guards empty groups", () => {
		assert.strictEqual(
			groupName("draftPosition", { name: "undrafted" }),
			"Undrafted",
		);
		assert.strictEqual(
			groupName("college", { name: "undrafted" }),
			"undrafted",
		);
		assert.strictEqual(perPlayer(10, 4), 2.5);
		assert.strictEqual(perPlayer(10, 0), 0);
	});
});
