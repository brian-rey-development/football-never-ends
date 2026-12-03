import {
	afterAll,
	afterEach,
	assert,
	beforeAll,
	beforeEach,
	expect,
	test,
	vi,
} from "vitest";
import { unwrap } from "@dumbmatter/idb";
import { COLLEGE_PID_BASE, PLAYER } from "../../../../common/constants.ts";
import type { PlayerRatings } from "@fne/football";
import type { Player } from "../../../../common/types/player.ts";
import { makeCollegeRow } from "../../../../test/collegeFixtures.ts";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import { resetCache } from "../../../../test/helpers.ts";
import { COLLEGE_STORE_NAMES } from "../../../../common/storeDefs.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import college from "../index.ts";
import {
	commitPending,
	discardPending,
	forEachCollegePlayer,
	hasPending,
	readAllRecords,
	readCollegePlayers,
	readRecord,
	stageDelete,
	stagePatch,
	stagePlayers,
	stageRecord,
	stageRecordDelete,
} from "./db.ts";
import { encodeWeek } from "@fne/college";

const LID = 7811;
const SEASON = 2016;
const PRO_PID = 7;
const NEW_WEIGHT = 311;
const TEAM = { ctid: 3 } as never;
const SEASON_RECORD = { season: SEASON } as never;
const WEEK_RECORD = encodeWeek(SEASON, {
	week: 2,
	scheduled: [],
	games: [],
	injuries: [],
	active: [],
});
const ROSTER_RECORD = { season: SEASON } as never;

const collegeRow = () => makeCollegeRow(SEASON);

const stored = (pid: number) => idb.league.get("players", pid);

const nextRatings = (p: Player): PlayerRatings => ({
	...p.ratings.at(-1)!,
	season: p.ratings.at(-1)!.season + 1,
});

const read = async (pid: number) => (await readCollegePlayers([pid]))[0];

const storeRows = async (count: number) => {
	const pids = await stagePlayers(
		Array.from({ length: count }, () => collegeRow()),
	);
	await commitPending();
	return pids;
};

const dump = async () => ({
	players: await idb.league.getAll("players"),
	stores: await Promise.all(
		COLLEGE_STORE_NAMES.map((store) => idb.league.getAll(store)),
	),
});

const stageOneOfEverything = async (pids: number[]) => {
	await stagePlayers([collegeRow()]);
	stagePatch(pids[0]!, { set: { weight: NEW_WEIGHT } });
	stageDelete([pids[1]!]);
	stageRecord("collegeTeams", TEAM);
	stageRecord("collegeSeasons", SEASON_RECORD);
	stageRecord("collegeWeeks", WEEK_RECORD);
	stageRecord("collegeRosters", ROSTER_RECORD);
};

const failNextTransaction = () => {
	const real = idb.league.transaction.bind(idb.league);
	vi.spyOn(idb.league, "transaction").mockImplementationOnce(((
		...args: Parameters<typeof real>
	) => {
		const tx = real(...args);
		queueMicrotask(() => tx.abort());
		// The database proxy wraps what the spy returns, and wrapping a wrapped transaction would give it a second done promise that nobody awaits
		return unwrap(tx);
	}) as unknown as typeof real);
};

beforeAll(() => openFakeLeague(LID));
afterAll(closeFakeLeague);

beforeEach(async () => {
	discardPending();
	await idb.league.clear("players");
	await Promise.all(
		COLLEGE_STORE_NAMES.map((store) => idb.league.clear(store)),
	);
});

afterEach(() => {
	vi.restoreAllMocks();
});

test("a staged player is readable at once and stored only by a commit", async () => {
	const [pid] = await stagePlayers([collegeRow()]);
	assert.strictEqual(pid, COLLEGE_PID_BASE);
	assert.strictEqual((await read(pid!))?.pid, pid);
	assert.isUndefined(await stored(pid!));
	assert.isTrue(hasPending());

	await commitPending();
	assert.strictEqual((await stored(pid!))?.tid, PLAYER.COLLEGE);
	assert.isFalse(hasPending());
});

test("a row that is not a college player is refused, and nothing is staged", async () => {
	const rows = [collegeRow(), { ...collegeRow(), tid: PLAYER.FREE_AGENT }];
	await expect(stagePlayers(rows)).rejects.toThrow(/college/i);
	assert.isFalse(hasPending());
});

test("pids staged before a commit do not collide, and continue after it", async () => {
	const first = await stagePlayers([collegeRow(), collegeRow()]);
	const second = await stagePlayers([collegeRow()]);
	assert.deepStrictEqual(
		[...first, ...second],
		[COLLEGE_PID_BASE, COLLEGE_PID_BASE + 1, COLLEGE_PID_BASE + 2],
	);

	await commitPending();
	assert.deepStrictEqual(await stagePlayers([collegeRow()]), [
		COLLEGE_PID_BASE + 3,
	]);
});

test("after a discard the next pid comes from the database again", async () => {
	await storeRows(2);
	await stagePlayers([collegeRow()]);
	discardPending();
	assert.deepStrictEqual(await stagePlayers([collegeRow()]), [
		COLLEGE_PID_BASE + 2,
	]);
});

test("a patch on a stored row is visible at once and stored by the commit", async () => {
	const [pid] = await storeRows(1);
	const before = (await stored(pid!))!;
	const added = nextRatings(before);
	stagePatch(pid!, { appendRatings: added, set: { weight: NEW_WEIGHT } });

	const seen = (await read(pid!))!;
	assert.strictEqual(seen.weight, NEW_WEIGHT);
	assert.strictEqual(seen.ratings.length, before.ratings.length + 1);
	assert.strictEqual(seen.hgt, before.hgt);
	assert.strictEqual((await stored(pid!))!.weight, before.weight);

	await commitPending();
	const after = (await stored(pid!))!;
	assert.strictEqual(after.weight, NEW_WEIGHT);
	assert.deepStrictEqual(after.ratings.at(-1), added);
	assert.strictEqual(after.ratings.length, before.ratings.length + 1);
});

test("a ratings row for a season the player already has replaces it", async () => {
	const [pid] = await storeRows(1);
	const before = (await stored(pid!))!;
	const added = nextRatings(before);
	stagePatch(pid!, { appendRatings: added });
	stagePatch(pid!, { appendRatings: { ...added, ovr: added.ovr + 1 } });
	await commitPending();

	const after = (await stored(pid!))!;
	assert.strictEqual(after.ratings.length, before.ratings.length + 1);
	assert.strictEqual(after.ratings.at(-1)!.ovr, added.ovr + 1);
});

test("a patch on a row that was never stored is merged into that row", async () => {
	const [pid] = await stagePlayers([collegeRow()]);
	stagePatch(pid!, { set: { weight: NEW_WEIGHT } });
	assert.strictEqual((await read(pid!))!.weight, NEW_WEIGHT);

	await commitPending();
	assert.strictEqual((await stored(pid!))!.weight, NEW_WEIGHT);
});

test("a staged deletion hides the row at once and removes it at the commit", async () => {
	const pids = await storeRows(2);
	stageDelete([pids[0]!]);
	assert.isUndefined(await read(pids[0]!));
	assert.isDefined(await stored(pids[0]!));

	await commitPending();
	assert.isUndefined(await stored(pids[0]!));
	assert.isDefined(await stored(pids[1]!));
});

test("deleting a row that was never stored leaves nothing to write", async () => {
	const [pid] = await stagePlayers([collegeRow()]);
	stageDelete([pid!]);
	assert.isUndefined(await read(pid!));
	await commitPending();
	assert.strictEqual(await idb.league.count("players"), 0);
});

test("a pro row is never read, patched or deleted through the college league", async () => {
	await idb.league.put("players", {
		...collegeRow(),
		tid: PLAYER.RETIRED,
		pid: PRO_PID,
	} as Player);
	stagePatch(PRO_PID, { set: { weight: NEW_WEIGHT } });
	assert.isUndefined(await read(PRO_PID));
	await commitPending();
	assert.notStrictEqual((await stored(PRO_PID))!.weight, NEW_WEIGHT);

	stageDelete([PRO_PID]);
	await commitPending();
	assert.isDefined(await stored(PRO_PID));
});

test("a watch flag and a note written before the commit survive it", async () => {
	const [pid] = await storeRows(1);
	stagePatch(pid!, { set: { weight: NEW_WEIGHT } });
	const row = (await stored(pid!))!;
	await idb.league.put("players", {
		...row,
		watch: 1,
		note: "seen live",
		noteBool: 1,
	});
	await commitPending();

	const after = (await stored(pid!))!;
	assert.strictEqual(after.weight, NEW_WEIGHT);
	assert.strictEqual(after.watch, 1);
	assert.strictEqual(after.note, "seen live");
});

test("a discard leaves the database exactly as it was", async () => {
	const pids = await storeRows(3);
	const before = await dump();
	await stageOneOfEverything(pids);
	discardPending();
	await commitPending();

	assert.isFalse(hasPending());
	assert.deepStrictEqual(await dump(), before);
	assert.strictEqual((await read(pids[0]!))!.weight, before.players[0]!.weight);
});

test("records are read pending first, and stored by the commit", async () => {
	stageRecord("collegeTeams", TEAM);
	stageRecord("collegeWeeks", WEEK_RECORD);
	assert.deepStrictEqual(await readRecord("collegeTeams", 3), TEAM);
	assert.deepStrictEqual(
		await readRecord("collegeWeeks", [SEASON, 2]),
		WEEK_RECORD,
	);
	assert.deepStrictEqual(await readAllRecords("collegeTeams"), [TEAM]);
	assert.strictEqual(await idb.league.count("collegeTeams"), 0);

	await commitPending();
	assert.deepStrictEqual(await idb.league.get("collegeTeams", 3), TEAM);
	assert.deepStrictEqual(await readAllRecords("collegeTeams"), [TEAM]);
});

test("a staged record replaces the stored one with the same key", async () => {
	stageRecord("collegeTeams", TEAM);
	await commitPending();
	const renamed = { ctid: 3, name: "Renamed" } as never;
	stageRecord("collegeTeams", renamed);
	assert.deepStrictEqual(await readAllRecords("collegeTeams"), [renamed]);
});

test("a commit is one transaction over the players and the college stores", async () => {
	const pids = await storeRows(3);
	const spy = vi.spyOn(idb.league, "transaction");
	await stageOneOfEverything(pids);
	await commitPending();
	assert.strictEqual(spy.mock.calls.length, 1);
});

test("a commit that fails writes nothing and keeps everything pending", async () => {
	const pids = await storeRows(3);
	const before = await dump();
	await stageOneOfEverything(pids);

	failNextTransaction();
	await expect(commitPending()).rejects.toThrow();
	assert.deepStrictEqual(await dump(), before);
	assert.isTrue(hasPending());
	assert.strictEqual((await read(pids[0]!))!.weight, NEW_WEIGHT);
	assert.isUndefined(await read(pids[1]!));

	await commitPending();
	assert.isFalse(hasPending());
	assert.strictEqual((await stored(pids[0]!))!.weight, NEW_WEIGHT);
	assert.isUndefined(await stored(pids[1]!));
	assert.strictEqual(await idb.league.count("players"), 3);
	assert.strictEqual(await idb.league.count("collegeWeeks"), 1);
});

test("a write that throws aborts the whole commit", async () => {
	await stagePlayers([collegeRow()]);
	stageRecord("collegeSeasons", {} as never);
	await expect(commitPending()).rejects.toThrow();

	assert.strictEqual(await idb.league.count("players"), 0);
	assert.isTrue(hasPending());
});

test("a change staged while a commit is running is kept for the next one", async () => {
	const [pid] = await stagePlayers([collegeRow()]);
	const running = commitPending();
	stagePatch(pid!, { set: { weight: NEW_WEIGHT } });
	assert.strictEqual((await read(pid!))!.weight, NEW_WEIGHT);
	await running;

	assert.notStrictEqual((await stored(pid!))!.weight, NEW_WEIGHT);
	assert.strictEqual((await read(pid!))!.weight, NEW_WEIGHT);
	assert.isTrue(hasPending());
	await commitPending();
	assert.strictEqual((await stored(pid!))!.weight, NEW_WEIGHT);
});

test("a failed commit keeps the changes staged while it ran, in order", async () => {
	const [pid] = await storeRows(1);
	stagePatch(pid!, { set: { weight: NEW_WEIGHT } });
	failNextTransaction();
	const running = commitPending();
	stagePatch(pid!, { set: { weight: NEW_WEIGHT + 1 } });
	await expect(running).rejects.toThrow();

	assert.strictEqual((await read(pid!))!.weight, NEW_WEIGHT + 1);
	await commitPending();
	assert.strictEqual((await stored(pid!))!.weight, NEW_WEIGHT + 1);
});

test("every college player is visited once, with pending changes applied", async () => {
	const pids = await storeRows(5);
	const [staged] = await stagePlayers([collegeRow()]);
	stageDelete([pids[1]!]);
	stagePatch(pids[2]!, { set: { weight: NEW_WEIGHT } });
	await idb.league.put("players", {
		...collegeRow(),
		tid: PLAYER.RETIRED,
		pid: PRO_PID,
	} as Player);

	const seen: Player[] = [];
	const sizes: number[] = [];
	await forEachCollegePlayer((batch) => {
		seen.push(...batch);
		sizes.push(batch.length);
	}, 2);

	assert.deepStrictEqual(
		seen.map((p) => p.pid),
		[pids[0], pids[2], pids[3], pids[4], staged],
	);
	assert.strictEqual(seen[1]!.weight, NEW_WEIGHT);
	assert.isAtMost(Math.max(...sizes), 2);
});

test("the service reads a college player through pending changes", async () => {
	const [pid] = await stagePlayers([collegeRow()]);
	assert.strictEqual((await college.service.getPlayer(pid!))?.pid, pid);
});

test("attach puts the college world in the pro league's save, once", async () => {
	await resetCache({});
	g.setWithoutSavingToDB("collegeLeague", true);
	college.attach();
	college.attach();
	assert.strictEqual(idb.cache.flushParticipants.length, 1);
	assert.strictEqual(idb.cache.flushListeners.length, 0);
	college.detach();
});

test("attach does nothing when the college league is off", async () => {
	await resetCache({});
	g.setWithoutSavingToDB("collegeLeague", false);
	college.attach();
	assert.strictEqual(idb.cache.flushParticipants.length, 0);
});

test("detach stops saving and drops what was not saved", async () => {
	await resetCache({});
	g.setWithoutSavingToDB("collegeLeague", true);
	college.attach();
	await stagePlayers([collegeRow()]);
	college.detach();

	assert.strictEqual(idb.cache.flushParticipants.length, 0);
	assert.isFalse(hasPending());
});

test("a staged record delete hides the stored record and removes it at the commit", async () => {
	stageRecord("collegeWeeks", WEEK_RECORD);
	stageRecord("collegeTeams", TEAM);
	await commitPending();
	stageRecordDelete("collegeWeeks", [SEASON, WEEK_RECORD.week]);

	assert.isUndefined(
		await readRecord("collegeWeeks", [SEASON, WEEK_RECORD.week]),
	);
	assert.deepStrictEqual(await readAllRecords("collegeWeeks"), []);
	assert.isTrue(hasPending());
	assert.strictEqual(await idb.league.count("collegeWeeks"), 1);

	await commitPending();
	assert.strictEqual(await idb.league.count("collegeWeeks"), 0);
	assert.strictEqual(await idb.league.count("collegeTeams"), 1);
	assert.isFalse(hasPending());
});

test("a record staged again after its delete is kept", async () => {
	stageRecord("collegeWeeks", WEEK_RECORD);
	await commitPending();
	stageRecordDelete("collegeWeeks", [SEASON, WEEK_RECORD.week]);
	stageRecord("collegeWeeks", WEEK_RECORD);

	assert.deepStrictEqual(
		await readRecord("collegeWeeks", [SEASON, WEEK_RECORD.week]),
		WEEK_RECORD,
	);
	await commitPending();
	assert.strictEqual(await idb.league.count("collegeWeeks"), 1);
});

test("a record staged and deleted before any commit is never stored", async () => {
	stageRecord("collegeWeeks", WEEK_RECORD);
	stageRecordDelete("collegeWeeks", [SEASON, WEEK_RECORD.week]);
	assert.isUndefined(
		await readRecord("collegeWeeks", [SEASON, WEEK_RECORD.week]),
	);
	await commitPending();
	assert.strictEqual(await idb.league.count("collegeWeeks"), 0);
});

test("a discarded record delete leaves the stored record", async () => {
	stageRecord("collegeWeeks", WEEK_RECORD);
	await commitPending();
	stageRecordDelete("collegeWeeks", [SEASON, WEEK_RECORD.week]);
	discardPending();
	assert.deepStrictEqual(
		await readRecord("collegeWeeks", [SEASON, WEEK_RECORD.week]),
		WEEK_RECORD,
	);
});
