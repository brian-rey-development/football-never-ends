import {
	CACHED_STORE_NAMES,
	STORE_DEFS,
	cacheIndexesOf,
	mapCachedStores,
	type CacheIndexName,
	type CachedStoreName,
	type LoadedStoreName,
} from "../../common/storeDefs.ts";
import type { IndexInfo } from "./cacheIndexKeys.ts";
import { GET_DATA, type GetData } from "./cacheLoaders.ts";

// Only the stores with a cache entry in STORE_DEFS. Keep in memory only player info for non-retired players and team info for the current season.
export type Store = CachedStoreName;
export type Index = CacheIndexName;

export const STORES: Store[] = CACHED_STORE_NAMES;

export type StoreInfo = {
	pk: string;
	pkType: "number" | "string";
	autoIncrement: boolean;
	getData: GetData | undefined;
	indexes: IndexInfo[];
	getDataWithAutoSaveDisabled: boolean;
};

const hasLoader = (store: Store): store is LoadedStoreName =>
	!("startsEmpty" in STORE_DEFS[store].cache);

export const storeInfos: Record<Store, StoreInfo> = mapCachedStores(
	(store) => ({
		pk: STORE_DEFS[store].keyPath,
		pkType: STORE_DEFS[store].cache.pkType,
		autoIncrement: "autoIncrement" in STORE_DEFS[store],
		getData: hasLoader(store) ? GET_DATA[store] : undefined,
		indexes: cacheIndexesOf(store),
		getDataWithAutoSaveDisabled:
			"reloadAtNewSeasonWithoutAutoSave" in STORE_DEFS[store].cache,
	}),
);

export const index2store = {} as Record<Index, Store>;
export const index2info = {} as Record<Index, IndexInfo>;
for (const store of STORES) {
	for (const index of storeInfos[store].indexes) {
		index2store[index.name] = store;
		index2info[index.name] = index;
	}
}
