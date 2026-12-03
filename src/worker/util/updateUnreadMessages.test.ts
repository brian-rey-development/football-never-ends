import { assert, describe, test } from "vitest";
import { countUnreadMessages } from "./updateUnreadMessages.ts";

describe("countUnreadMessages", () => {
	test("returns 0 for an empty inbox", () => {
		assert.strictEqual(countUnreadMessages([]), 0);
	});

	test("returns 0 when every message is read", () => {
		assert.strictEqual(
			countUnreadMessages([{ read: true }, { read: true }]),
			0,
		);
	});

	test("counts only the unread messages", () => {
		assert.strictEqual(
			countUnreadMessages([{ read: false }, { read: true }, { read: false }]),
			2,
		);
	});
});
