import type { CacheRecords } from "./CacheRecords.ts";
import type { Index, Store } from "./cacheStores.ts";

export class StoreAPI<
	Input,
	Output,
	ID extends string | number,
	MyIndex extends Index = never,
> {
	cache: CacheRecords;

	store: Store;

	constructor(cache: CacheRecords, store: Store) {
		this.cache = cache;
		this.store = store;
	}

	get(id: ID): Promise<Output | undefined> {
		if (typeof id !== "number" && typeof id !== "string") {
			throw new Error("Invalid input type");
		}

		return this.cache._get<Output>(this.store, id);
	}

	getAll(): Promise<Output[]> {
		return this.cache._getAll<Output>(this.store);
	}

	getAllByKey(): Promise<Record<ID, Output>> {
		return this.cache._getAllByKey<Record<ID, Output>>(this.store);
	}

	// Pending deletes are records deleted from the cache, but not yet deleted from IndexedDB. They only exist once the cache is filled, so only call these after awaiting another method, like getAll. Unlike the other methods, these are synchronous, so they can be used while reading from IndexedDB.
	hasPendingDelete(id: ID): boolean {
		return this.cache._deletes[this.store].has(id);
	}

	numPendingDeletes(): number {
		return this.cache._deletes[this.store].size;
	}

	// Not sure how to type key as ID in some methods below
	indexGet(
		index: MyIndex,
		key: number | string | (number | string | boolean)[],
	): Promise<Output | undefined> {
		return this.cache._indexGet<Output>(index, key);
	}

	indexGetAll(
		index: MyIndex,
		key: number | string | unknown[],
	): Promise<Output[]> {
		return this.cache._indexGetAll<Output>(index, key);
	}

	add(obj: Input): Promise<ID> {
		return this.cache._add(this.store, obj) as Promise<ID>;
	}

	addAll(objs: Iterable<Input>): Promise<void> {
		return this.cache._addAll(this.store, objs);
	}

	put(obj: Input): Promise<ID> {
		return this.cache._put(this.store, obj) as Promise<ID>;
	}

	putAll(objs: Iterable<Input>): Promise<void> {
		return this.cache._putAll(this.store, objs);
	}

	delete(id: ID): Promise<void> {
		return this.cache._delete(this.store, id);
	}

	clear(): Promise<void> {
		return this.cache._clear(this.store);
	}
}
