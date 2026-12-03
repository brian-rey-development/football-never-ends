import { PLAYER } from "../../common/constants.ts";
import getAll from "../../common/getAll.ts";
import type { LeagueDB } from "../../common/leagueDb.ts";
import type { LoadedStoreName } from "../../common/storeDefs.ts";
import type { IDBPTransaction } from "@dumbmatter/idb";
import type { Row } from "./cacheIndexKeys.ts";

export const NUM_SEASON_LEADERS_CACHE = 50;

export const NUM_PRIOR_SEASONS_TEAM_SEASONS = 2;

// The league dashboard shows recent events, which can go back to the previous season
export const NUM_PRIOR_SEASONS_EVENTS = 1;

export type GetData = (
	tx: IDBPTransaction<LeagueDB>,
	season: number,
) => Promise<Row[]> | Row[];

// Which rows of a store the cache holds when a league opens or a season starts. Everything else stays in IndexedDB and is read through the merged views.
export const GET_DATA: Record<LoadedStoreName, GetData> = {
	// Current season
	allStars: (tx, season) => tx.objectStore("allStars").getAll(season),
	draftPicks: (tx) => tx.objectStore("draftPicks").getAll(),
	// Current season and NUM_PRIOR_SEASONS_EVENTS before it
	events: (tx, season) => {
		return tx
			.objectStore("events")
			.index("season")
			.getAll(IDBKeyRange.bound(season - NUM_PRIOR_SEASONS_EVENTS, season));
	},
	executives: (tx) => tx.objectStore("executives").getAll(),
	tasks: (tx) => tx.objectStore("tasks").getAll(),
	gameAttributes: (tx) => tx.objectStore("gameAttributes").getAll(),
	// Current season
	games: (tx, season) =>
		getAll(tx.objectStore("games").index("season"), season),
	// Current season
	headToHeads: (tx, season) => tx.objectStore("headToHeads").getAll(season),
	negotiations: (tx) => tx.objectStore("negotiations").getAll(),
	players: async (tx) => {
		const store = tx.objectStore("players");

		// Non-retired players
		const players1 = await store
			.index("tid")
			.getAll(IDBKeyRange.lowerBound(PLAYER.UNDRAFTED));
		const players2 = await store
			.index("tid")
			.getAll(PLAYER.UNDRAFTED_FANTASY_TEMP);
		const players = players1.concat(players2);

		// Retired players who are still owed money by a team that released them. This index only has players who are still owed, see updateOwedByTids.
		const pids = new Set(players.map((p) => p.pid));
		for (const p of await store.index("owedByTids").getAll()) {
			if (!pids.has(p.pid)) {
				players.push(p);
			}
		}

		return players;
	},
	// Current season
	playoffSeries: (tx, season) => tx.objectStore("playoffSeries").getAll(season),
	savedTrades: (tx) => tx.objectStore("savedTrades").getAll(),
	savedTradingBlock: (tx) => tx.objectStore("savedTradingBlock").getAll(),
	draftBoards: (tx) => tx.objectStore("draftBoards").getAll(),
	schedule: (tx) => tx.objectStore("schedule").getAll(),
	scheduledEvents: (tx, season) => {
		return tx.objectStore("scheduledEvents").index("season").getAll(season);
	},
	// Get enough for any non-retired player
	seasonLeaders: (tx, season) => {
		return tx
			.objectStore("seasonLeaders")
			.getAll(IDBKeyRange.bound(season - NUM_SEASON_LEADERS_CACHE, Infinity));
	},
	// Past 3 seasons
	teamSeasons: (tx, season) => {
		return tx
			.objectStore("teamSeasons")
			.index("season, tid")
			.getAll(
				IDBKeyRange.bound(
					[season - NUM_PRIOR_SEASONS_TEAM_SEASONS],
					[season, ""],
				),
			);
	},
	// Current season
	teamStats: (tx, season) => {
		return tx
			.objectStore("teamStats")
			.index("season, tid")
			.getAll(IDBKeyRange.bound([season], [season, ""]));
	},
	teams: (tx) => tx.objectStore("teams").getAll(),
	trade: (tx) => tx.objectStore("trade").getAll(),
};
