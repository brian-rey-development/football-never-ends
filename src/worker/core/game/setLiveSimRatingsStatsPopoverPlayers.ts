import type { PlayerRatings } from "@fne/football";
import type { GameResults } from "./types.ts";
import type { NonEmptyArray } from "@fne/kernel";
import { idb } from "../../db/idb.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";

// Maximally conservative - scan all the players and get pids from there, rather than looking at tids and the database, in case somehow a tid changed
const collectPids = (results: GameResults[]) => {
	const pids = [];
	for (const result of results) {
		for (const t of result.team) {
			for (const p of t.player) {
				pids.push(p.id);
			}
		}
	}
	return pids;
};

const snapshotPlayer = <
	P extends { ratings: PlayerRatings[]; stats: { [key: string]: unknown }[] },
>(
	p: P,
) => {
	const currentStats = p.stats.at(-1);
	// Rather than cloning the entire object, just clone the part that we care about remaining constant (current stats row, and also ratings in case of injury)
	const stats = currentStats
		? [...p.stats.slice(0, -1), helpers.deepCopy(currentStats)]
		: [];

	return {
		...p,
		ratings: [...p.ratings] as NonEmptyArray<PlayerRatings>,
		stats,
	};
};

export const setLiveSimRatingsStatsPopoverPlayers = async (
	results: GameResults[],
) => {
	const pids = collectPids(results);
	const players = (await idb.merged.players.getAll({ pids })).map(
		snapshotPlayer,
	);

	local.liveSimRatingsStatsPopoverPlayers = {};
	for (const p of players) {
		local.liveSimRatingsStatsPopoverPlayers[p.pid] = p;
	}
};
