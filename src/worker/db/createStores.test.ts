import { deleteDB, unwrap } from "@dumbmatter/idb";
import { afterAll, assert, beforeAll, test } from "vitest";
import { LEAGUE_DATABASE_VERSION } from "../../common/constants.ts";
import { STORE_DEFS, STORE_NAMES } from "../../common/storeDefs.ts";
import {
	installFakeIndexedDB,
	uninstallFakeIndexedDB,
} from "../../test/fakeLeague.ts";
import connectLeague from "./connectLeague.ts";

const NEW_LID = 920;

type IndexDef = {
	keyPath: string | readonly string[];
	multiEntry?: true;
	unique?: true;
};

const describeIndex = (index: IDBIndex) => ({
	keyPath: index.keyPath,
	multiEntry: index.multiEntry,
	unique: index.unique,
});

const expectedIndex = ({ keyPath, multiEntry, unique }: IndexDef) => ({
	keyPath: typeof keyPath === "string" ? keyPath : [...keyPath],
	multiEntry: multiEntry === true,
	unique: unique === true,
});

const actualStore = (store: IDBObjectStore) => ({
	keyPath: store.keyPath,
	autoIncrement: store.autoIncrement,
	indexes: Object.fromEntries(
		[...store.indexNames].map((name) => [
			name,
			describeIndex(store.index(name)),
		]),
	),
});

const expectedStore = (def: (typeof STORE_DEFS)[keyof typeof STORE_DEFS]) => {
	const indexes: Record<string, IndexDef> = "indexes" in def ? def.indexes : {};
	return {
		keyPath: typeof def.keyPath === "string" ? def.keyPath : [...def.keyPath],
		autoIncrement: "autoIncrement" in def,
		indexes: Object.fromEntries(
			Object.entries(indexes).map(([name, index]) => [
				name,
				expectedIndex(index),
			]),
		),
	};
};

beforeAll(installFakeIndexedDB);
afterAll(uninstallFakeIndexedDB);

test("a new league database has every store and index of STORE_DEFS and nothing else", async () => {
	const db = await connectLeague(NEW_LID);
	try {
		assert.strictEqual(db.version, LEAGUE_DATABASE_VERSION);
		assert.sameMembers([...db.objectStoreNames], STORE_NAMES);
		const transaction = unwrap(db).transaction(STORE_NAMES);
		for (const name of STORE_NAMES) {
			assert.deepStrictEqual(
				actualStore(transaction.objectStore(name)),
				expectedStore(STORE_DEFS[name]),
				name,
			);
		}
	} finally {
		db.close();
		await deleteDB(`league${NEW_LID}`);
	}
});
