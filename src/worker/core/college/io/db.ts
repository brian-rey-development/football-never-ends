import { COLLEGE_PID_BASE, PLAYER } from "../../../../common/constants.ts";
import { isCollegePlayer } from "../../../../common/isCollegePlayer.ts";
import type { CollegeSeason } from "@fne/college";
import type {
	Player,
	PlayerWithoutKey,
} from "../../../../common/types/player.ts";
import type { StoreNames } from "@dumbmatter/idb";
import type {
	FlushParticipant,
	FlushTransaction,
} from "../../../db/CacheFlush.ts";
import type { LeagueDB } from "../../../../common/leagueDb.ts";
import { idb } from "../../../db/idb.ts";
import {
	COLLEGE_STORE_NAMES,
	type CollegeStoreName,
} from "../../../../common/storeDefs.ts";
import * as pending from "./pending.ts";
import type {
	CollegeKey,
	CollegePatch,
	CollegeRecord,
	Layer,
} from "./pending.ts";

export type { CollegePatch } from "./pending.ts";

const READ_BATCH = 500;

const collegeOnly = (p: Player | undefined) =>
	p && isCollegePlayer(p) ? p : undefined;

const highestStoredPid = async () => {
	const range = IDBKeyRange.lowerBound(COLLEGE_PID_BASE);
	const tx = idb.league.transaction("players");
	const cursor = await tx.store.openKeyCursor(range, "prev");
	return cursor ? cursor.key : COLLEGE_PID_BASE - 1;
};

// Only the last season document is read, since the pid counter never goes back and season documents grow large
const lastMarkedPid = async () => {
	const cursor = await idb.league
		.transaction("collegeSeasons")
		.store.openCursor(null, "prev");
	const staged = [...pending.pendingRecords("collegeSeasons").values()];
	const marked = [cursor?.value, ...staged].map((record) => record?.nextPid);
	return Math.max(COLLEGE_PID_BASE, ...marked.map((pid) => pid ?? 0));
};

const assertAllCollege = (rows: PlayerWithoutKey[]) => {
	if (!rows.every(isCollegePlayer)) {
		throw new Error("Only college players can be added to the college league");
	}
};

// Reads the next free pid once, so rows can be staged later without waiting. Another caller may have set it while this one was reading.
export const primePids = async () => {
	if (pending.knownNextPid() !== undefined) {
		return;
	}
	const [stored, marked] = [await highestStoredPid(), await lastMarkedPid()];
	if (pending.knownNextPid() === undefined) {
		pending.setNextPid(Math.max(stored + 1, marked));
	}
};

export const nextCollegePid = () => {
	const next = pending.knownNextPid();
	if (next === undefined) {
		throw new Error("primePids has to finish before the next pid is known");
	}
	return next;
};

// A staged change makes the league unsaved, as a pro change does, so the automatic save comes for it even when the pro league itself is unchanged
const unsaved = <T>(result: T) => {
	idb.cache?.markDirty();
	return result;
};

// For work that must not yield, after primePids
export const stagePlayersNow = (rows: PlayerWithoutKey[]) => {
	assertAllCollege(rows);
	const first = pending.knownNextPid();
	if (first === undefined) {
		throw new Error("primePids has to finish before players are staged");
	}
	const pids = pending.reservePids(first, rows.length);
	pending.addRows(rows.map((row, i) => ({ ...row, pid: pids[i]! }) as Player));
	return unsaved(pids);
};

/** @internal only the tests stage rows through this entry, production stages through stagePlayersNow */
export const stagePlayers = async (rows: PlayerWithoutKey[]) => {
	assertAllCollege(rows);
	await primePids();
	return stagePlayersNow(rows);
};

export const stagePatch = (pid: number, patch: CollegePatch) =>
	unsaved(pending.addPatch(pid, patch));

export const stageDelete = (pids: readonly number[]) =>
	unsaved(pending.addDeletes(pids));

export const stageRecord = <S extends CollegeStoreName>(
	store: S,
	record: CollegeRecord<S>,
) => unsaved(pending.addRecord(store, record));

export const stageRecordDelete = (store: CollegeStoreName, key: CollegeKey) =>
	unsaved(pending.addRecordDelete(store, key));

export const hasPending = () => pending.hasPending();

/** @internal tests read the size of the staged writes */
export const pendingSize = () => pending.size();

export const discardPending = () => pending.reset();

const viewStored = (pid: number, row: Player | undefined) =>
	pending.viewPlayer(pid, collegeOnly(row));

const isPlayer = (p: Player | undefined): p is Player => p !== undefined;

// Rows come back with pending changes applied and are shared with the pending state, so a caller changes one only through stagePatch
export const readCollegePlayers = async (pids: readonly number[]) => {
	const tx = idb.league.transaction("players");
	const rows = await Promise.all(pids.map((pid) => tx.store.get(pid)));
	return rows.map((row, i) => viewStored(pids[i]!, row)).filter(isPlayer);
};

export const getCollegePlayer = async (pid: number) =>
	(await readCollegePlayers([pid]))[0];

const storedCollegeRows = () =>
	idb.league.getAllFromIndex("players", "tid", PLAYER.COLLEGE);

// The stored rows and the pending view are taken at one moment. A save that landed between two reads would move staged rows out of both, and the caller would work on a roster with players missing.
const collegeSnapshot = async () => {
	const stored = await storedCollegeRows();
	const storedPids = new Set(stored.map((row) => row.pid));
	const staged = pending.stagedPids().filter((pid) => !storedPids.has(pid));
	return [
		...stored.map((row) => viewStored(row.pid, row)),
		...staged.map((pid) => viewStored(pid, undefined)),
	].filter(isPlayer);
};

const chunks = <T>(items: T[], size: number) =>
	Array.from({ length: Math.ceil(items.length / size) }, (_, i) =>
		items.slice(i * size, (i + 1) * size),
	);

const isWaiting = (p: Player) => p.collegeCareer?.left !== undefined;

// The players of the college world. One who left and waits for the pro league is not among them.
export const forEachCollegePlayer = async (
	visit: (batch: Player[]) => void,
	batchSize = READ_BATCH,
) => {
	const active = (await collegeSnapshot()).filter((p) => !isWaiting(p));
	chunks(active, batchSize).forEach((batch) => visit(batch));
};

// The players on a roster and the ones who left and wait, from one read of the rows. Two reads would each pay for every row, and a save between them could show a player on both sides or on neither.
export const readCollegeWorld = async () => {
	const rows = await collegeSnapshot();
	return {
		active: rows.filter((p) => !isWaiting(p)),
		waiting: rows.filter(isWaiting),
	};
};

// Every row the college world holds, the players on a roster and the ones who left and wait
export const readEveryCollegeRow = () => collegeSnapshot();

// Players who left college and wait for the pro league to take them, for its draft or as undrafted free agents. They are on no roster and no step of the college world changes them.
export const readWaitingPlayers = async () =>
	(await collegeSnapshot()).filter(isWaiting);

export const readRecord = async <S extends CollegeStoreName>(
	store: S,
	key: CollegeKey,
): Promise<CollegeRecord<S> | undefined> =>
	pending.pendingRecord(store, key) ??
	(pending.recordGone(store, key)
		? undefined
		: await idb.league.get(store, key as never));

const blankSeason = (season: number): CollegeSeason => ({
	season,
	offseasonStep: 0,
	nextPid: nextCollegePid(),
});

// The season document as it stands, staged or stored, or a new one
export const seasonDoc = async (season: number): Promise<CollegeSeason> => {
	await primePids();
	return (await readRecord("collegeSeasons", season)) ?? blankSeason(season);
};

// Every writer of a season document changes the copy that is current when it stages, never one it read earlier, so the offseason marker and a revealed week cannot erase each other. The pending copy is read again after the wait because another update may have staged one meanwhile.
/** @internal tests drive concurrent season document writers through it */
export const updateSeasonDoc = async (
	season: number,
	change: (doc: CollegeSeason) => CollegeSeason,
) => {
	await primePids();
	const stored = await readRecord("collegeSeasons", season);
	const staged = pending.pendingRecord("collegeSeasons", season);
	stageRecord(
		"collegeSeasons",
		change(staged ?? stored ?? blankSeason(season)),
	);
};

export const readAllRecords = async <S extends CollegeStoreName>(
	store: S,
): Promise<CollegeRecord<S>[]> => {
	const merged = new Map<string, CollegeRecord<S>>();
	const stored = await idb.league.getAll(store);
	const gone = pending.goneKeys(store);
	for (const record of stored) {
		const key = pending.storedRecordKey(store, record);
		if (!gone.has(key)) {
			merged.set(key, record);
		}
	}
	for (const [key, record] of pending.pendingRecords(store)) {
		merged.set(key, record);
	}
	return [...merged.values()];
};

const WRITE_STORES: StoreNames<LeagueDB>[] = [
	"players",
	...COLLEGE_STORE_NAMES,
];

const openWrite = (): FlushTransaction =>
	idb.league.transaction(WRITE_STORES, "readwrite");

type WriteTransaction = FlushTransaction;
const playersOf = (tx: WriteTransaction) => tx.objectStore("players");

type PlayersStore = ReturnType<typeof playersOf>;

const deleteStored = async (store: PlayersStore, pid: number) => {
	if (collegeOnly(await store.get(pid))) {
		await store.delete(pid);
	}
};

// Reading and writing inside the commit's transaction keeps whatever the league worker wrote to the row a moment ago
const patchStored = async (
	store: PlayersStore,
	pid: number,
	patches: CollegePatch[],
) => {
	const row = collegeOnly(await store.get(pid));
	if (row) {
		await store.put(pending.applyPatches(row, patches));
	}
};

// Async, so a put that throws becomes a rejection the commit waits for with the others
const putRow = async (store: PlayersStore, row: Player) => {
	await store.put(row);
};

const putRecord = async <S extends CollegeStoreName>(
	tx: WriteTransaction,
	name: S,
	record: CollegeRecord<S>,
) => {
	await tx.objectStore(name).put(record as never);
};

const writePlayers = (store: PlayersStore, layer: Layer) => [
	...[...layer.deletes].map((pid) => deleteStored(store, pid)),
	...[...layer.rows.values()].map((row) => putRow(store, row)),
	...[...layer.patches].map(([pid, patches]) =>
		patchStored(store, pid, patches),
	),
];

const writeRecords = (tx: WriteTransaction, layer: Layer) =>
	COLLEGE_STORE_NAMES.flatMap((name) => [
		...[...layer.gone[name].values()].map((key) =>
			tx.objectStore(name).delete(key as never),
		),
		...[...layer.records[name].values()].map((record) =>
			putRecord(tx, name, record),
		),
	]);

const settled = (work: Promise<unknown>[]) =>
	Promise.allSettled(work).then((results) => {
		const failed = results.find((result) => result.status === "rejected");
		if (failed) {
			throw failed.reason;
		}
	});

const abortQuietly = (tx: WriteTransaction) => {
	try {
		tx.abort();
	} catch {}
};

const queueLayer = (tx: WriteTransaction, layer: Layer) =>
	settled([...writePlayers(playersOf(tx), layer), ...writeRecords(tx, layer)]);

// A put that throws leaves the transaction open with the writes before it, and it would commit them unless it is aborted
const writeLayer = async (layer: Layer) => {
	const tx = openWrite();
	const done = tx.done;
	done.catch(() => {});
	try {
		await queueLayer(tx, layer);
		await done;
	} catch (error) {
		abortQuietly(tx);
		throw error;
	}
};

const writeFlight = async () => {
	try {
		await writeLayer(pending.takeFlight());
		pending.landFlight();
	} catch (error) {
		pending.returnFlight();
		throw error;
	}
};

let running: Promise<void> | undefined;

const idle = async () => {
	while (running) {
		await running.catch(() => {});
	}
};

// One transaction, so a save that is cut short leaves the college world at its last saved state and never between two steps
export const commitPending = async () => {
	// Not through idle, which would wait a turn even with nothing running and let a change staged right after this call into the flight
	while (running) {
		await running.catch(() => {});
	}
	if (!pending.hasPending()) {
		return;
	}
	running = writeFlight();
	try {
		await running;
	} finally {
		running = undefined;
	}
};

type Flight = { ended: () => void };
let joined: Flight | undefined;

// The flush owns the transaction and tells how it ended, so a commit of the college world alone waits for that as it waits for one of its own
const startJoined = () => {
	const { promise, resolve } = Promise.withResolvers<void>();
	running = promise;
	joined = { ended: resolve };
};

const endJoined = (settle: () => void) => {
	settle();
	running = undefined;
	joined?.ended();
	joined = undefined;
};

// The college world in the pro league's save: its changes go into the transaction the cache opened for its own, and both are stored or neither is
const flushParticipant: FlushParticipant = {
	stores: WRITE_STORES,
	ready: idle,
	hasWork: () => running === undefined && pending.hasPending(),
	unsaved: () => pending.hasPending(),
	join: (tx) => {
		startJoined();
		return queueLayer(tx, pending.takeFlight());
	},
	landed: () => endJoined(pending.landFlight),
	failed: () => endJoined(pending.returnFlight),
};

// Idempotent, since a league that was just created from a file joins before its first open does
export const joinFlush = () => {
	const participants = idb.cache.flushParticipants;
	if (!participants.includes(flushParticipant)) {
		participants.push(flushParticipant);
	}
};

export const leaveFlush = () => {
	const participants = idb.cache?.flushParticipants ?? [];
	const index = participants.indexOf(flushParticipant);
	if (index >= 0) {
		participants.splice(index, 1);
	}
};
