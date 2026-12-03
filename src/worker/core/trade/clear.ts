import { idb } from "../../db/idb.ts";

type ClearType = "all" | "other" | "user" | "keepUntradeable";

const shouldClearSide = (type: ClearType, i: number) =>
	type === "all" ||
	(type === "user" && i === 0) ||
	(type === "other" && i === 1) ||
	type === "keepUntradeable";

// Removes the players and picks of the given sides from the trade
const clear = async (type: ClearType = "all") => {
	const tr = await idb.cache.trade.get(0);
	if (!tr) {
		return;
	}

	for (const [i, t] of tr.teams.entries()) {
		if (shouldClearSide(type, i)) {
			t.pids = [];
			t.dpids = [];
			if (type !== "keepUntradeable") {
				t.pidsExcluded = [];
				t.dpidsExcluded = [];
			}
		}
	}

	await idb.cache.trade.put(tr);
};

export default clear;
