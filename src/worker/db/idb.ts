import type { IDBPDatabase } from "@dumbmatter/idb";
import Cache from "./Cache.ts";
import type { LeagueDB } from "../../common/leagueDb.ts";
import connectMeta from "./connectMeta.ts";
import * as merged from "./merged/index.ts";
import { SafeIdb } from "./SafeIdb.ts";

// Cache.ts and connectMeta.ts import this module back, through the cache's flush and the logging of a failed connection. Whichever of them loads first runs this module before its own class or function exists, so neither is read until it is used.
let cache: Cache | undefined;

export const idb = {
	get cache(): Cache {
		cache ??= new Cache();
		return cache;
	},
	set cache(value: Cache) {
		cache = value;
	},
	// @ts-expect-error not opened until a league is loaded, and typed as open so every caller can skip a check
	league: undefined as IDBPDatabase<LeagueDB>,
	merged,
	meta: new SafeIdb(() => connectMeta()),
};
