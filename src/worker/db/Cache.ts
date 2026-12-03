import {
	COLLEGE_PID_BASE,
	ERROR_MESSAGE_UNDEFINED_SEASON,
} from "../../common/constants.ts";
import type { LeagueDB } from "../../common/leagueDb.ts";
import { getField } from "../../common/utils.ts";
import type {
	CacheIndexNameOf,
	StoreKeyType,
	StoreRowCached,
	StoreRowInput,
} from "../../common/storeDefs.ts";
import g from "../util/g.ts";
import local from "../util/local.ts";
import { CacheFlush } from "./CacheFlush.ts";
import { StoreAPI } from "./StoreAPI.ts";
import type { Row } from "./cacheIndexKeys.ts";
import { STORES, storeInfos, type Store } from "./cacheStores.ts";
import { idb } from "./idb.ts";
import type { IDBPTransaction } from "@dumbmatter/idb";

type CacheStores = {
	[S in Store]: StoreAPI<
		StoreRowInput<S>,
		StoreRowCached<S>,
		StoreKeyType<S>,
		CacheIndexNameOf<S>
	>;
};

// The store fields are assigned in the constructor, one for each store in STORE_DEFS that has a cache entry. A class cannot declare computed members any other way, so it merges with an interface.
// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging
interface Cache extends CacheStores {}

// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging
class Cache extends CacheFlush {
	newLeague: boolean;

	constructor() {
		super();
		this.newLeague = false;

		for (const store of STORES) {
			Object.assign(this, { [store]: new StoreAPI(this, store) });
		}
	}

	// append is for autoSave false in rare situations
	async _loadStore(
		store: Store,
		transaction: IDBPTransaction<LeagueDB>,
		season: number,
		append: boolean,
	) {
		const storeInfo = storeInfos[store];
		if (!append) {
			this._deletes[store] = new Set();
			this._dirtyRecords[store] = new Set();
		}

		{
			// No getData implies no need to store any records in cache except new ones
			const data = storeInfo.getData
				? await storeInfo.getData(transaction, season)
				: [];
			if (!append) {
				this._data[store] = {};
			}

			for (const row of data) {
				const key = row[storeInfo.pk] as number | string;
				this._data[store][key] = row;
			}

			this._refreshIndexes(store);
		}

		{
			// Special case for games is due to interaction with schedule (see hack below)
			if (storeInfo.autoIncrement || store === "games") {
				this._maxIds[store] = -1;

				// College players have their own pid range, which the cache's counter must not jump into
				const range =
					store === "players"
						? IDBKeyRange.upperBound(COLLEGE_PID_BASE, true)
						: undefined;
				const cursor = await transaction
					.objectStore(store)
					.openCursor(range, "prev");
				if (cursor) {
					this._maxIds[store] = getField(cursor.value, storeInfo.pk) as number;
				}
			}
		}
	}

	// Load database from disk and save in cache, wiping out any prior values in cache
	async fill(season?: number) {
		this._validateStatus("empty", "full");

		this._setStatus("filling");

		const db = idb.league;

		let season2 = season;

		if (season2 === undefined) {
			try {
				season2 = g.get("season");
			} catch {}
		}

		if (season2 === undefined) {
			const seasonAttr = await db.get("gameAttributes", "season");

			if (typeof seasonAttr?.value === "number") {
				season2 = seasonAttr.value;
			}
		}

		if (season2 === undefined) {
			// Seems that gameAttributes is empty when this happens, possibly due to Chrome inappropriately deleting things?
			throw new Error(ERROR_MESSAGE_UNDEFINED_SEASON);
		}

		if (local.autoSave) {
			this._data = {} as Record<Store, Record<number | string, Row>>;
		}

		for (const store of STORES) {
			if (local.autoSave) {
				await this._loadStore(store, db.transaction([store]), season2, false);
			} else if (storeInfos[store].getDataWithAutoSaveDisabled) {
				await this._loadStore(store, db.transaction([store]), season2, true);
			}
		}

		if (local.autoSave) {
			this._dirty = false;
		}

		this._db = db;
		this._setStatus("full");
	}
}

export default Cache;
