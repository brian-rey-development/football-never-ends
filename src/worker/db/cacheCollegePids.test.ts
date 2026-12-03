import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import { COLLEGE_PID_BASE, PLAYER } from "../../common/constants.ts";
import { closeFakeLeague, openFakeLeague } from "../../test/fakeLeague.ts";
import Cache from "./Cache.ts";
import { idb } from "./idb.ts";
import generate from "../core/player/generate.ts";

const LID = 7803;
const SEASON = 2016;
const HIGHEST_PRO_PID = 12;
const EMPTY_COUNTER = -1;

const proRow = (pid: number) => ({
	...generate(0, 25, SEASON - 3, true),
	pid,
});

const collegeRow = (pid: number) => ({
	...generate(PLAYER.COLLEGE, 19, SEASON + 3, false),
	pid,
});

const filledCounter = async () => {
	const cache = new Cache();
	await cache.fill(SEASON);
	return cache._maxIds.players;
};

beforeAll(() => openFakeLeague(LID));
afterAll(closeFakeLeague);

beforeEach(async () => {
	await idb.league.clear("players");
});

test("college pids do not move the pro player counter", async () => {
	await idb.league.put("players", proRow(HIGHEST_PRO_PID));
	await idb.league.put("players", collegeRow(COLLEGE_PID_BASE + 5));

	assert.strictEqual(await filledCounter(), HIGHEST_PRO_PID);
});

test("a league with only college players starts the pro counter from the beginning", async () => {
	await idb.league.put("players", collegeRow(COLLEGE_PID_BASE));

	assert.strictEqual(await filledCounter(), EMPTY_COUNTER);
});

test("a promoted player keeps the pro counter out of the college range", async () => {
	await idb.league.put("players", proRow(HIGHEST_PRO_PID));
	const cache = new Cache();
	await cache.fill(SEASON);

	await cache.players.put(proRow(COLLEGE_PID_BASE + 5));

	assert.strictEqual(cache._maxIds.players, HIGHEST_PRO_PID);
});
