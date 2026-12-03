import { COLLEGE_PID_BASE } from "../../common/constants.ts";
import { CacheIndexes } from "./CacheIndexes.ts";
import { retype, type Row } from "./cacheIndexKeys.ts";
import { storeInfos, type Store } from "./cacheStores.ts";

// A promoted player keeps their college pid, which must never become the base of the pro counter
const isCollegePid = (store: Store, id: number) =>
	store === "players" && id >= COLLEGE_PID_BASE;

export class CacheRecords extends CacheIndexes {
	_deletes: Record<Store, Set<number | string>>;

	_dirty: boolean;

	_dirtyRecords: Record<Store, Set<number | string>>;

	_maxIds: Record<Store, number>;

	constructor() {
		super();
		this._deletes = {} as Record<Store, Set<number | string>>;
		this._dirty = false;
		this._dirtyRecords = {} as Record<Store, Set<number | string>>;
		this._maxIds = {} as Record<Store, number>;
	}

	// For work that is saved with the league and lives outside the cache, so the next automatic flush saves it
	markDirty() {
		this._dirty = true;
	}

	// Whether there is anything to flush. Check this before showing a "Saving..." status, to prevent UI flicker when there is nothing to save
	get dirty() {
		return this._dirty;
	}

	async _get<Output>(
		store: Store,
		id: number | string,
	): Promise<Output | undefined> {
		await this._waitForStatus("full");
		return retype<Output | undefined>(this._data[store][id]);
	}

	async _getAll<Output>(store: Store): Promise<Output[]> {
		await this._waitForStatus("full");
		return retype<Output[]>(Object.values(this._data[store]));
	}

	async _getAllByKey<Output>(store: Store): Promise<Output> {
		await this._waitForStatus("full");
		return retype<Output>(this._data[store]);
	}

	_storeObj(type: "add" | "put", store: Store, obj: Row): number | string {
		const pk = storeInfos[store].pk;

		if (Object.hasOwn(obj, pk)) {
			const id = obj[pk] as number | string;
			// This only checks primary key against the cache. Checking against IndexedDB would be slow. Alternatively, we could just not allow objects including the primary key with add, but I'm worried that could break something in the current code
			if (type === "add" && this._data[store][id]) {
				throw new Error(`Primary key "${id}" already exists in "${store}"`);
			}

			// Only stores with a numeric primary key have a counter
			const numericId = id as number;
			if (
				Object.hasOwn(this._maxIds, store) &&
				numericId > this._maxIds[store] &&
				!isCollegePid(store, numericId)
			) {
				this._maxIds[store] = numericId;
			}
		} else {
			if (!storeInfos[store].autoIncrement) {
				throw new Error(
					`Primary key field "${pk}" is required for non-autoincrementing store "${store}"`,
				);
			}

			// HACK - special case for schedule store, maxId can come from schedule or games because we can't rely on schedule always being populated
			if (store === "schedule" && this._maxIds.schedule < this._maxIds.games) {
				this._maxIds.schedule = this._maxIds.games;
			}

			this._maxIds[store] += 1;
			obj[pk] = this._maxIds[store];
		}

		this._checkUniqueInDatabase(store, obj);

		const storedId = obj[pk] as number | string;
		const prevObj = this._data[store][storedId];
		this._data[store][storedId] = obj;

		// Need to have the correct type here for IndexedDB
		const idParsed =
			storeInfos[store].pkType === "number"
				? Number.parseInt(String(storedId))
				: storedId;

		this._dirtyRecords[store].add(idParsed);

		this._dirty = true;

		this._markDirtyIndexes(store, obj, prevObj);

		return storedId;
	}

	// The id the next added row will get, for stores with auto incrementing keys
	async nextId(store: Store): Promise<number> {
		await this._waitForStatus("full");
		return this._maxIds[store] + 1;
	}

	async _add(store: Store, obj: unknown): Promise<number | string> {
		await this._waitForStatus("full");
		return this._storeObj("add", store, retype<Row>(obj));
	}

	async _addAll(store: Store, objs: Iterable<unknown>): Promise<void> {
		await this._waitForStatus("full");
		for (const obj of objs) {
			this._storeObj("add", store, retype<Row>(obj));
		}
	}

	async _put(store: Store, obj: unknown): Promise<number | string> {
		await this._waitForStatus("full");
		return this._storeObj("put", store, retype<Row>(obj));
	}

	async _putAll(store: Store, objs: Iterable<unknown>): Promise<void> {
		await this._waitForStatus("full");
		for (const obj of objs) {
			this._storeObj("put", store, retype<Row>(obj));
		}
	}

	async _delete(store: Store, id: number | string) {
		await this._waitForStatus("full");

		if (Object.hasOwn(this._data[store], id)) {
			delete this._data[store][id];
		}

		// Need to have the correct type here for IndexedDB
		const idParsed =
			storeInfos[store].pkType === "number" && typeof id === "string"
				? Number.parseInt(id)
				: id;

		this._deletes[store].add(idParsed);

		this._dirty = true;

		this._markDirtyIndexes(store);
	}

	async _clear(store: Store) {
		await this._waitForStatus("full");

		for (const id of Object.keys(this._data[store])) {
			delete this._data[store][id];

			// Need to have the correct type here for IndexedDB
			const idParsed =
				storeInfos[store].pkType === "number" ? Number.parseInt(id) : id;

			this._deletes[store].add(idParsed);
		}

		this._dirty = true;

		this._markDirtyIndexes(store);
	}
}
