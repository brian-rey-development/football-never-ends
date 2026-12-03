import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import { last } from "@fne/kernel";
import {
	makeCollegeRow,
	storeCollegeRows,
} from "../../../../test/collegeFixtures.ts";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import { resetCache } from "../../../../test/helpers.ts";
import api from "../../../api/index.ts";
import { idb } from "../../../db/idb.ts";
import recomputeOvr from "../../debug/recomputeOvr.ts";
import { getCollegePlayer } from "./db.ts";

const LID = 7806;
const SEASON = 2016;
const STORED_OVR_OFFSET = 7;

const KEEP_EVERYTHING = {
	boxScores: false,
	events: false,
	teamStats: false,
	teamHistory: false,
	retiredPlayersUnnotable: false,
	retiredPlayers: false,
	playerStatsUnnotable: false,
	playerStats: false,
};

// A college row whose history a pro cleanup would rewrite: a stored overall that differs from the pro formula, and two seasons of ratings
const collegeRowWithHistory = () => {
	const row = makeCollegeRow(SEASON);
	const current = last(row.ratings);
	current.ovr += STORED_OVR_OFFSET;
	row.ratings.unshift({ ...current, season: current.season - 1 });
	return row;
};

let pid = 0;

beforeAll(() => openFakeLeague(LID));
afterAll(closeFakeLeague);

beforeEach(async () => {
	await idb.league.clear("players");
	await resetCache({});
	[pid = 0] = await storeCollegeRows([collegeRowWithHistory()]);
});

test("recomputing overalls leaves college rows alone", async () => {
	const before = await getCollegePlayer(pid);
	await recomputeOvr();
	assert.deepStrictEqual(await getCollegePlayer(pid), before);
});

test("deleting old player stats leaves college rows alone", async () => {
	await api.main.deleteOldData({ ...KEEP_EVERYTHING, playerStats: true });
	assert.strictEqual((await getCollegePlayer(pid))?.ratings.length, 2);
});

test("deleting stats of unnotable players leaves college rows alone", async () => {
	await api.main.deleteOldData({
		...KEEP_EVERYTHING,
		playerStatsUnnotable: true,
	});
	assert.strictEqual((await getCollegePlayer(pid))?.ratings.length, 2);
});
