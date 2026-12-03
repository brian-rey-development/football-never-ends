import type { IDBPDatabase } from "@dumbmatter/idb";
import type { LeagueDB } from "../../../../common/leagueDb.ts";
import type {
	GameAttributesLeague,
	GameAttributesLeagueWithHistory,
} from "../../../../common/types/gameAttributes.ts";
import Cache from "../../../db/Cache.ts";
import { idb } from "../../../db/idb.ts";
import helpers from "../../../util/helpers.ts";
import { toUI } from "../../../util/toUI.ts";
import g from "../../../util/g.ts";
import setGameAttributes from "../setGameAttributes.ts";

/** Everything before this wrote to the database directly. From here on, the new league is the current league, and the code after it uses idb.league and idb.cache like the rest of the app. */
export const switchToNewLeague = async (
	db: IDBPDatabase<LeagueDB>,
	lid: number,
	season: number,
) => {
	idb.league = db;

	// Clear old game attributes from g, to make sure the new ones are saved to the db in setGameAttributes
	helpers.resetG();
	g.setWithoutSavingToDB("lid", lid);
	await toUI("resetLeague", []);

	if (idb.cache) {
		idb.cache.stopAutoFlush();
	}

	idb.cache = new Cache();
	idb.cache.newLeague = true;
	await idb.cache.fill(season);
};

// setGameAttributes is not expecting gameAttributes with history, so this could break in subtle ways in the future! Object.assign hands it over without a cast.
const withoutHistoryType = (
	gameAttributes: Partial<GameAttributesLeagueWithHistory>,
) =>
	Object.assign<
		Partial<GameAttributesLeague>,
		Partial<GameAttributesLeagueWithHistory>
	>({}, gameAttributes);

/** Writes gameAttributes to DB in special way, to get extra functionality from setGameAttributes and because it's not in the database native format in leagueData (object, not array like others). */
export const saveGameAttributes = async (
	gameAttributes: GameAttributesLeagueWithHistory,
) => {
	const toUpdate: Partial<GameAttributesLeagueWithHistory> = {
		...gameAttributes,
	};

	// Hack! Need to not include lid in the update here, because then it gets sent to the UI and is seen in Controller before the URL changes, which interferes with running beforeLeague when the first view in the new league is loaded. lol
	delete toUpdate.lid;

	// This gets put on in createGameAttributes, but we don't want to write it to DB
	g.setWithoutSavingToDB("teamInfoCache", gameAttributes.teamInfoCache);
	delete toUpdate.teamInfoCache;

	await setGameAttributes(withoutHistoryType(toUpdate), {
		// This is needed or some real draft picks may be overwritten
		skipDraftGenPicks: true,
	});
};
