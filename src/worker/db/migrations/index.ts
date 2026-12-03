import { FIRST_LEAGUE_DATABASE_VERSION } from "../../../common/constants.ts";
import type { Migration, MigrationContext } from "./types.ts";

/** FNE's own migrations, oldest first. Each one is a file here named after its version and bumps LEAGUE_DATABASE_VERSION. */
export const MIGRATIONS: readonly Migration[] = [];

/** Applies every migration newer than the version of the database, oldest first. */
export const upgradeLeagueDatabase = async (context: MigrationContext) => {
	if (context.oldVersion < FIRST_LEAGUE_DATABASE_VERSION) {
		throw new Error(
			`League database version ${context.oldVersion} was not made by this game, the oldest it opens is ${FIRST_LEAGUE_DATABASE_VERSION}`,
		);
	}
	for (const migration of MIGRATIONS) {
		if (context.oldVersion < migration.version) {
			await migration.run(context);
		}
	}
};
