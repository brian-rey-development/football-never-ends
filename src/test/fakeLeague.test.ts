import { assert, beforeEach, test } from "vitest";
import { installFakeIndexedDB, uninstallFakeIndexedDB } from "./fakeLeague.ts";

const globals = globalThis as Record<string, unknown>;
const EARLIER = { name: "a database installed by an earlier test file" };

beforeEach(() => {
	delete globals.indexedDB;
	delete globals.IDBCursor;
});

test("uninstalling gives back the database that was there before", () => {
	globals.indexedDB = EARLIER;
	globals.IDBCursor = EARLIER;

	installFakeIndexedDB();
	uninstallFakeIndexedDB();

	assert.strictEqual(globals.indexedDB, EARLIER);
	assert.strictEqual(globals.IDBCursor, EARLIER);
});

test("uninstalling removes the fake database when there was none before", () => {
	installFakeIndexedDB();
	assert.isDefined(globals.indexedDB);

	uninstallFakeIndexedDB();

	assert.isUndefined(globals.indexedDB);
	assert.isUndefined(globals.IDBCursor);
});
