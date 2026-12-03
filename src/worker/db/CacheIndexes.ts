import cmp from "./cmp.ts";
import { CacheBase } from "./CacheBase.ts";
import {
	isArrayIndex,
	moveRow,
	recordPlacement,
	samePlacement,
	type Buckets,
	type IndexedRow,
	type Placement,
} from "./cacheIndex.ts";
import {
	getIndexKey,
	getIndexKeys,
	getPlacement,
	isIncremental,
	parseInfinity,
	retype,
	sameKeys,
	stringifyInfinity,
	type IndexInfo,
	type Row,
} from "./cacheIndexKeys.ts";
import {
	index2info,
	index2store,
	storeInfos,
	type Index,
	type Store,
} from "./cacheStores.ts";

// The check scans every indexed row on every query, so the profiling harness turns it off to time only what players run
let staleRowChecks = __NODE_ENV === "test";

/** @internal the profiling harness and tests switch the check */
export const setStaleRowChecks = (enabled: boolean) => {
	const previous = staleRowChecks;
	staleRowChecks = enabled;
	return () => {
		staleRowChecks = previous;
	};
};

export class CacheIndexes extends CacheBase {
	_dirtyIndexes: Set<Store>;

	_indexes: Record<Index, Record<string, Row | Row[]>>;

	// For multiEntry indexes, the keys each row was indexed under. Rows are usually mutated in place before being put back in the cache, so this is the only way to tell if a key was removed from a row.
	_multiEntryKeys: Partial<Record<Index, Map<object, unknown[]>>>;

	// For indexes updated one row at a time, the key each row is indexed under, for the same reason as _multiEntryKeys
	_indexKeys: Partial<Record<Index, Map<IndexedRow, unknown>>>;

	constructor() {
		super();
		this._dirtyIndexes = new Set();
		this._indexes = {} as Record<Index, Record<string, Row | Row[]>>;
		this._multiEntryKeys = {};
		this._indexKeys = {};
	}

	// prevRow is the row that was in the cache with the same primary key before row was stored
	_markDirtyIndexes(store: Store, row?: Row, prevRow?: Row) {
		const indexes = storeInfos[store].indexes;
		if (!indexes || this._dirtyIndexes.has(store)) {
			return;
		}

		if (row) {
			// Indexes reference the previous object, so they need to be rebuilt no matter what the keys are
			if (prevRow !== undefined && prevRow !== row) {
				this._markStoreDirty(store, row);
				return;
			}

			for (const index of indexes) {
				if (index.multiEntry) {
					const prevKeys = this._multiEntryKeys[index.name]?.get(row) ?? [];
					if (!sameKeys(prevKeys, getIndexKeys(index, row))) {
						this._markStoreDirty(store, row);

						break;
					}

					continue;
				}

				if (isIncremental(index)) {
					if (!this._updateIndexForRow(store, index, row)) {
						this._markStoreDirty(store, row);

						break;
					}

					continue;
				}

				const key = getIndexKey(index, row);

				if (this._indexes[index.name]![String(key)] !== row) {
					this._markStoreDirty(store, row);

					break;
				}
			}
		} else {
			this._markStoreDirty(store);
		}
	}

	// A rebuild indexes rows under whatever keys they have at that moment, which would hide a row changed in place but not put back, so tests look for one first. Only row, the one being put, may legitimately have a new key.
	_markStoreDirty(store: Store, row?: IndexedRow) {
		if (staleRowChecks && !this._dirtyIndexes.has(store)) {
			for (const index of storeInfos[store].indexes ?? []) {
				this._assertNoStaleRows(index.name, row);
			}
		}
		this._dirtyIndexes.add(store);
	}

	// Moves row to where it belongs in an index, without rebuilding the whole index. Returns false if this can't be done the same way a rebuild would do it, in which case the index needs a rebuild.
	_updateIndexForRow(store: Store, index: IndexInfo, row: IndexedRow) {
		const { pk, pkType } = storeInfos[store];
		const keys = this._indexKeys[index.name];

		// Rebuilds add rows in the order of Object.values, which is primary key order only for array index keys
		if (!keys || pkType !== "number" || !isArrayIndex(String(row[pk]))) {
			return false;
		}

		const from: Placement = keys.has(row) ? { key: keys.get(row) } : undefined;
		const to = getPlacement(index, row);
		if (samePlacement(from, to)) {
			return true;
		}

		// An index that is updated one row at a time is neither unique nor multiEntry, so it holds a list of rows per key
		const current = this._indexes[index.name] as Buckets;
		const buckets = moveRow(current, row, from, to, pk);
		if (!buckets) {
			return false;
		}
		this._indexes[index.name] = buckets;
		recordPlacement(keys, row, to);
		return true;
	}

	_refreshIndexes(store: Store) {
		const storeInfo = storeInfos[store];

		if (storeInfo.indexes) {
			const rows = Object.values(this._data[store]);
			for (const index of storeInfo.indexes) {
				const values: Record<string, Row | Row[]> = {};
				const buckets: Record<string, Row[]> = {};
				this._indexes[index.name] = values;

				if (index.multiEntry) {
					const multiEntryKeys = new Map<object, unknown[]>();
					this._multiEntryKeys[index.name] = multiEntryKeys;

					for (const row of rows) {
						const keys = getIndexKeys(index, row);
						for (const key of keys) {
							const bucket = (buckets[key as string] ??= []);
							bucket.push(row);
							values[key as string] = bucket;
						}
						multiEntryKeys.set(row, keys);
					}

					continue;
				}

				const indexKeys = isIncremental(index)
					? new Map<IndexedRow, unknown>()
					: undefined;
				if (indexKeys) {
					this._indexKeys[index.name] = indexKeys;
				}

				for (const row of rows) {
					const key = getIndexKey(index, row);

					if (!index.unique) {
						const bucket = (buckets[String(key)] ??= []);
						bucket.push(row);
						values[String(key)] = bucket;
						indexKeys?.set(row, key);
					} else {
						values[String(key)] = row;
					}
				}
			}

			this._dirtyIndexes.delete(store);
		}
	}

	_checkIndexFreshness(index: Index) {
		const store = index2store[index];

		if (this._dirtyIndexes.has(store)) {
			this._refreshIndexes(store);
		}

		if (staleRowChecks) {
			this._assertNoStaleRows(index);
		}
	}

	// Indexes reflect each row as of its last put, so code that changes a row's key in place has to put it back before anything uses the index. Tests fail loudly instead of reading the old placement.
	_assertNoStaleRows(index: Index, ignored?: IndexedRow) {
		const keys = this._indexKeys[index];
		if (!keys) {
			return;
		}
		const info = index2info[index];
		const { pk } = storeInfos[index2store[index]];
		for (const [row, indexedKey] of keys) {
			const key = getIndexKey(info, row);
			if (key !== indexedKey && row !== ignored) {
				throw new Error(
					`Row ${String(row[pk])} has key ${String(key)} but is still indexed under ${String(indexedKey)} in "${index}". Put the row back in the cache before using the index.`,
				);
			}
		}
	}

	async _indexGet<Output>(
		index: Index,
		key: number | string | (number | string | boolean)[],
	): Promise<Output | undefined> {
		await this._waitForStatus("full");

		this._checkIndexFreshness(index);

		// Array keys are special, because they need to be stored in a JS object and then recovered
		const actualKey = Array.isArray(key) ? stringifyInfinity(key) : key;
		const val = this._indexes[index][actualKey as string];

		if (Array.isArray(val)) {
			return retype<Output | undefined>(val[0]);
		}

		return retype<Output | undefined>(val);
	}

	// Key is kind of like IDB key range, except there is no "only" support for compound keys so in that case you have to query like [[2018, 1], [2018, 1]] instead of [2018, 1], otherwise it can't tell if it's an "only" compound key or a min/max range for a numeric key
	async _indexGetAll<Output>(
		index: Index,
		key: number | string | unknown[],
	): Promise<Output[]> {
		await this._waitForStatus("full");

		this._checkIndexFreshness(index);

		if (typeof key === "number" || typeof key === "string") {
			if (Object.hasOwn(this._indexes[index], key)) {
				const val = this._indexes[index][key];

				if (!Array.isArray(val)) {
					return retype<Output[]>([val]);
				}

				// A copy, because callers sort the result in place, which would otherwise reorder the index for every later query
				return retype<Output[]>([...val]);
			}

			return [];
		}

		const [min, max] = key;
		let output: unknown[] = [];

		for (const keyString of Object.keys(this._indexes[index])) {
			let keyParsed;

			// Array keys are special, because they need to be stored in a JS object and then recovered
			if (Array.isArray(min)) {
				keyParsed = parseInfinity(keyString);
			} else if (typeof min === "number") {
				keyParsed = Number(keyString);

				if (Number.isNaN(keyParsed)) {
					throw new Error(
						`Was expecting numeric key for index "${index}" but got "${keyString}"`,
					);
				}
			} else {
				keyParsed = keyString;
			}

			if (cmp(keyParsed, min) >= 0 && cmp(keyParsed, max) <= 0) {
				output = output.concat(this._indexes[index][keyString]);
			}
		}

		// A row in a multiEntry index can be under several keys in the range
		if (index2info[index].multiEntry) {
			return retype<Output[]>(Array.from(new Set(output)));
		}

		return retype<Output[]>(output);
	}

	// Throw if another row already has the same key in an index that is unique in IndexedDB, because otherwise the error would only happen when flushing, and then keep happening on every flush
	_checkUniqueInDatabase(store: Store, obj: Row) {
		const { indexes, pk } = storeInfos[store];
		if (!indexes) {
			return;
		}

		for (const index of indexes) {
			if (!index.uniqueInDatabase) {
				continue;
			}

			this._checkIndexFreshness(index.name);

			const key = getIndexKey(index, obj);
			// Only unique indexes are checked, so a key holds a single row
			const existing = this._indexes[index.name]![String(key)] as
				| Row
				| undefined;

			// The getIndexKey check is for a row whose key was changed in place but that hasn't been put back in the cache yet, so it's still indexed under its old key
			if (
				existing !== undefined &&
				existing[pk] !== obj[pk] &&
				getIndexKey(index, existing) === key
			) {
				throw new Error(
					`Duplicate key ${key} in unique index "${index.name}" of "${store}"`,
				);
			}
		}
	}
}
