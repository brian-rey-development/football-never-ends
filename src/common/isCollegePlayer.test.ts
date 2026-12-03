import { assert, test } from "vitest";
import { COLLEGE_PID_BASE, PLAYER } from "./constants.ts";
import { isCollegePlayer } from "./isCollegePlayer.ts";

const SIGNED_32_BIT_LIMIT = 2 ** 31;

test("the sentinel is below every tid the cache loads", () => {
	assert.isBelow(PLAYER.COLLEGE, PLAYER.UNDRAFTED);
	assert.notStrictEqual<number>(PLAYER.COLLEGE, PLAYER.UNDRAFTED_FANTASY_TEMP);
});

test("the sentinel is not shared with another player state", () => {
	const values: number[] = Object.values(PLAYER);
	assert.strictEqual(values.filter((v) => v === PLAYER.COLLEGE).length, 1);
});

test("only a row with the sentinel is a college player", () => {
	assert.isTrue(isCollegePlayer({ tid: PLAYER.COLLEGE }));
	for (const tid of [0, PLAYER.FREE_AGENT, PLAYER.UNDRAFTED, PLAYER.RETIRED]) {
		assert.isFalse(isCollegePlayer({ tid }));
	}
});

test("college pids fit in a signed 32 bit integer", () => {
	assert.isBelow(COLLEGE_PID_BASE, SIGNED_32_BIT_LIMIT);
});
