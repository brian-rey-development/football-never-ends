import { assert, test } from "vitest";
import type { WatchedPlayer, WatchStatus } from "@fne/football";
import { collegeNotice } from "./model.ts";

const player = (status: WatchStatus) => ({ status }) as WatchedPlayer;

test("nobody in college says nothing, since the Stats and Ratings pages leave nobody out", () => {
	assert.isUndefined(collegeNotice([player("team"), player("freeAgent")]));
	assert.isUndefined(collegeNotice([]));
});

test("one watched player in college is counted and named as left out of the Stats and Ratings pages", () => {
	assert.strictEqual(
		collegeNotice([player("team"), player("college")]),
		"1 watched player is in college, so the Stats and Ratings pages leave that player out.",
	);
});

test("several watched players in college are counted", () => {
	assert.strictEqual(
		collegeNotice([player("college"), player("college"), player("prospect")]),
		"2 watched players are in college, so the Stats and Ratings pages leave them out.",
	);
});
