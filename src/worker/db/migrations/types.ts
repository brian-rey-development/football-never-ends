import type { IDBPDatabase, IDBPTransaction } from "@dumbmatter/idb";
import type { LeagueDB, LeagueDBStoreNames } from "../../../common/leagueDb.ts";

type VersionChangeTransaction = IDBPTransaction<
	LeagueDB,
	LeagueDBStoreNames[],
	"versionchange"
>;

export type MigrationContext = {
	db: IDBPDatabase<LeagueDB>;
	transaction: VersionChangeTransaction;
	lid: number;
	oldVersion: number;
};

/** Brings a league database from the version before `version` to `version`. It runs when the database being opened is older than `version`. */
export type Migration = {
	version: number;
	run: (context: MigrationContext) => void | Promise<void>;
};
