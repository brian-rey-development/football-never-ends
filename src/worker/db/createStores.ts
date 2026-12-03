import {
	STORE_DEFS,
	STORE_NAMES,
	type StoreName,
} from "../../common/storeDefs.ts";

type IndexDefs = Record<
	string,
	{ keyPath: string | readonly string[]; multiEntry?: true; unique?: true }
>;

const mutableKeyPath = (keyPath: string | readonly string[]) =>
	typeof keyPath === "string" ? keyPath : [...keyPath];

const createIndexes = (objectStore: IDBObjectStore, indexes: IndexDefs) => {
	for (const [name, { keyPath, ...flags }] of Object.entries(indexes)) {
		const path = mutableKeyPath(keyPath);
		if (Object.keys(flags).length === 0) {
			objectStore.createIndex(name, path);
		} else {
			objectStore.createIndex(name, path, flags);
		}
	}
};

const createStore = (db: IDBDatabase, name: StoreName) => {
	const { keyPath, ...rest } = STORE_DEFS[name];
	const objectStore = db.createObjectStore(name, {
		keyPath: mutableKeyPath(keyPath),
		...("autoIncrement" in rest ? { autoIncrement: true } : {}),
	});

	if ("indexes" in rest) {
		createIndexes(objectStore, rest.indexes);
	}
};

/** Creates every store of STORE_DEFS with its indexes, for a league database that is new. Existing databases get a new store through a migration in `migrations/` instead. */
export const createStores = (db: IDBDatabase) => {
	for (const name of STORE_NAMES) {
		createStore(db, name);
	}
};
