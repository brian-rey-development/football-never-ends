import { idb } from "../../../db/idb.ts";

// The oldest a player can be and still count as one the owner wants to see play
const YOUNG_MAX_AGE = 24;

// Regular season starts by players aged 24 or younger, counting the players on the team now because the stats rows of those who left are not worth a scan of every player
export const youngStartsOf = async (
	tid: number,
	season: number,
): Promise<number> => {
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	let starts = 0;
	for (const p of players) {
		if (season - p.born.year > YOUNG_MAX_AGE) {
			continue;
		}
		for (const row of p.stats) {
			if (row.tid === tid && row.season === season && !row.playoffs) {
				starts += row.gs ?? 0;
			}
		}
	}
	return starts;
};
