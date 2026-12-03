import { assert, test } from "vitest";
import { PLAYER } from "./constants.ts";
import { whereHePlays } from "./whereHePlays.ts";

const ABBREVS: Record<number, string | undefined> = { 3: "ATL" };
const abbrevOf = (tid: number) => ABBREVS[tid];

test("a player on a team is where that team is", () => {
	assert.strictEqual(whereHePlays(3, abbrevOf), "ATL");
});

test("a player without a team is named for where he is", () => {
	assert.strictEqual(whereHePlays(PLAYER.FREE_AGENT, abbrevOf), "FA");
	assert.strictEqual(
		whereHePlays(PLAYER.UNDRAFTED, abbrevOf),
		"Draft prospect",
	);
	assert.strictEqual(whereHePlays(PLAYER.COLLEGE, abbrevOf), "College");
	assert.strictEqual(whereHePlays(PLAYER.RETIRED, abbrevOf), "Retired");
});

test("a team that is not known reads as a free agent", () => {
	assert.strictEqual(whereHePlays(17, abbrevOf), "FA");
});
