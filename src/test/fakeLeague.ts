import * as fakeIndexedDB from "fake-indexeddb";
import connectLeague from "../worker/db/connectLeague.ts";
import { idb } from "../worker/db/idb.ts";
import { resetG } from "./helpers.ts";

// The idb library needs these to exist globally. IDBKeyRange is already set globally in all tests.
const IDB_GLOBALS = [
	"IDBCursor",
	"IDBCursorWithValue",
	"IDBDatabase",
	"IDBIndex",
	"IDBObjectStore",
	"IDBOpenDBRequest",
	"IDBRequest",
	"IDBTransaction",
] as const;

type Globals = Record<string, unknown>;

const globals = globalThis as Globals;
const INSTALLED_NAMES = ["indexedDB", ...IDB_GLOBALS];
const replaced: Globals[] = [];

const currentGlobals = (): Globals =>
	Object.fromEntries(
		INSTALLED_NAMES.filter((name) => name in globals).map((name) => [
			name,
			globals[name],
		]),
	);

// Test files share one worker, so a file that installs the fake database has to put back what was there, which may be the database another file installed with fake-indexeddb/auto
export const installFakeIndexedDB = () => {
	replaced.push(currentGlobals());
	for (const name of IDB_GLOBALS) {
		globals[name] = fakeIndexedDB[name];
	}
	globals.indexedDB = new fakeIndexedDB.IDBFactory();
};

export const uninstallFakeIndexedDB = () => {
	const previous = replaced.pop() ?? {};
	for (const name of INSTALLED_NAMES) {
		if (name in previous) {
			globals[name] = previous[name];
		} else {
			delete globals[name];
		}
	}
};

export const openFakeLeague = async (lid: number) => {
	installFakeIndexedDB();
	resetG();
	idb.league = await connectLeague(lid);
};

export const closeFakeLeague = () => {
	idb.league.close();
	Object.assign(idb, { league: undefined });
	uninstallFakeIndexedDB();
};
