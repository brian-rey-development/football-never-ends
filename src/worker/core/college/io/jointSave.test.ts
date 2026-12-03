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
import { PLAYER } from "../../../../common/constants.ts";
import { makeCollegeRow } from "../../../../test/collegeFixtures.ts";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import { resetCache } from "../../../../test/helpers.ts";
import { COLLEGE_STORE_NAMES } from "../../../../common/storeDefs.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import college from "../index.ts";
import {
	commitPending,
	discardPending,
	hasPending,
	stageDelete,
	stagePlayers,
	stageRecord,
} from "./db.ts";

const LID = 7827;
const SEASON = 2016;
const PRO_PID = 12;
const SEASON_RECORD = { season: SEASON } as never;
const BROKEN_RECORD = {} as never;

const collegeRow = () => makeCollegeRow(SEASON);
const stored = (pid: number) => idb.league.get("players", pid);

const proRow = (pid: number, tid: number) => ({
	...makeCollegeRow(SEASON),
	pid,
	tid,
});

const dump = async () => ({
	players: await idb.league.getAll("players"),
	stores: await Promise.all(
		COLLEGE_STORE_NAMES.map((store) => idb.league.getAll(store)),
	),
});

const countTransactions = () => vi.spyOn(idb.league, "transaction");

const failNextTransaction = () => {
	const real = idb.league.transaction.bind(idb.league);
	vi.spyOn(idb.league, "transaction").mockImplementationOnce(((
		...args: Parameters<typeof real>
	) => {
		const tx = real(...args);
		queueMicrotask(() => tx.abort());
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
	await resetCache({}, { stubFlush: false });
	idb.cache._db = idb.league;
	local.autoSave = true;
	g.setWithoutSavingToDB("collegeLeague", true);
	college.attach();
});

afterEach(() => {
	college.detach();
	vi.restoreAllMocks();
});

test("a flush writes the pro league and the college world in one transaction", async () => {
	await idb.cache.players.put(proRow(PRO_PID, 0) as never);
	const [pid] = await stagePlayers([collegeRow()]);
	stageRecord("collegeSeasons", SEASON_RECORD);
	const transactions = countTransactions();

	await idb.cache.flush();

	assert.strictEqual(transactions.mock.calls.length, 1);
	assert.isDefined(await stored(PRO_PID));
	assert.isDefined(await stored(pid!));
	assert.strictEqual(await idb.league.count("collegeSeasons"), 1);
	assert.isFalse(hasPending());
});

test("a college write that fails saves nothing of the pro league either, and both are kept for the next flush", async () => {
	await idb.cache.players.put(proRow(PRO_PID, 0) as never);
	await stagePlayers([collegeRow()]);
	stageRecord("collegeSeasons", BROKEN_RECORD);
	const before = await dump();

	await expect(idb.cache.flush()).rejects.toThrow();

	assert.deepStrictEqual(await dump(), before);
	assert.isTrue(hasPending());
	assert.isTrue(idb.cache._dirtyRecords.players.has(PRO_PID));
});

test("a transaction cut short saves neither side, and the next flush saves both", async () => {
	await idb.cache.players.put(proRow(PRO_PID, 0) as never);
	const [pid] = await stagePlayers([collegeRow()]);
	const before = await dump();

	failNextTransaction();
	await expect(idb.cache.flush()).rejects.toThrow();
	assert.deepStrictEqual(await dump(), before);

	await idb.cache.flush();
	assert.isDefined(await stored(PRO_PID));
	assert.isDefined(await stored(pid!));
	assert.isFalse(hasPending());
});

test("college changes are saved by a flush that has no pro change to write", async () => {
	const [pid] = await stagePlayers([collegeRow()]);

	await idb.cache.flush();

	assert.isDefined(await stored(pid!));
	assert.isFalse(hasPending());
});

test("a prospect handed to the pro league keeps one row, the pro one", async () => {
	const [pid] = await stagePlayers([collegeRow()]);
	await idb.cache.flush();

	stageDelete([pid!]);
	await idb.cache.players.put(proRow(pid!, PLAYER.UNDRAFTED) as never);
	await idb.cache.flush();

	assert.strictEqual((await stored(pid!))?.tid, PLAYER.UNDRAFTED);
	assert.strictEqual(await idb.league.count("players"), 1);
});

test("a commit of the college world alone waits for a flush that is writing it", async () => {
	const [first] = await stagePlayers([collegeRow()]);
	const flushing = idb.cache.flush();
	const [second] = await stagePlayers([collegeRow()]);

	await Promise.all([flushing, commitPending()]);

	assert.isDefined(await stored(first!));
	assert.isDefined(await stored(second!));
	assert.isFalse(hasPending());
});

test("with saving off a flush writes neither side", async () => {
	local.autoSave = false;
	await idb.cache.players.put(proRow(PRO_PID, 0) as never);
	await stagePlayers([collegeRow()]);

	await idb.cache.flush();

	assert.strictEqual(await idb.league.count("players"), 0);
	assert.isTrue(hasPending());
});

test("unsaved college changes keep the cache dirty, so the automatic save comes for them", async () => {
	await stagePlayers([collegeRow()]);
	assert.isTrue(idb.cache._dirty);

	await idb.cache.flush();
	assert.isFalse(idb.cache._dirty);
});
