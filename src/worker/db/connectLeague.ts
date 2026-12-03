import { unwrap } from "@dumbmatter/idb";
import type { IDBPDatabase } from "@dumbmatter/idb";
import { LEAGUE_DATABASE_VERSION } from "../../common/constants.ts";
import type { LeagueDB } from "../../common/leagueDb.ts";
import connectIndexedDB from "./connectIndexedDB.ts";
import { createStores } from "./createStores.ts";
import { upgradeLeagueDatabase } from "./migrations/index.ts";

const create = (db: IDBPDatabase<LeagueDB>) => {
	createStores(unwrap(db));
};

const connectLeague = (lid: number) =>
	connectIndexedDB<LeagueDB>({
		name: `league${lid}`,
		version: LEAGUE_DATABASE_VERSION,
		lid,
		create,
		migrate: upgradeLeagueDatabase,
	});

export default connectLeague;
