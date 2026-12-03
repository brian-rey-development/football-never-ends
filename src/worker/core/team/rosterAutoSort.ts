import { idb } from "../../db/idb.ts";
import genDepth from "./genDepth.ts";
import type { Position } from "@fne/football";

const rosterAutoSort = async (
	tid: number,
	onlyNewPlayers?: boolean,
	pos?: Position,
) => {
	const t = await idb.cache.teams.get(tid);
	if (!t) {
		throw new Error("Invalid tid");
	}

	const playersFromCache = await idb.cache.players.indexGetAll(
		"playersByTid",
		tid,
	);

	t.depth = await genDepth(playersFromCache, t.depth, onlyNewPlayers, pos, tid);

	await idb.cache.teams.put(t);
};

export default rosterAutoSort;
