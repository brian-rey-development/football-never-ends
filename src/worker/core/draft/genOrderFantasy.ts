import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import setGameAttributes from "../league/setGameAttributes.ts";

// Set total draft order, snaking picks each round
const snakePicks = (
	tids: number[],
	numRounds: number,
	season: "fantasy" | "expansion",
) => {
	const draftPicksToSave = [];
	for (let round = 1; round <= numRounds; round++) {
		for (const [i, tid] of tids.entries()) {
			draftPicksToSave.push({
				tid,
				originalTid: tid,
				round,
				pick: i + 1,
				season,
			});
		}

		tids.reverse(); // Snake
	}
	return draftPicksToSave;
};

const genOrderFantasy = async (
	tids: number[],
	season: "fantasy" | "expansion" = "fantasy",
) => {
	const numRounds = g.get("minRosterSize");

	await idb.cache.draftPicks.addAll(snakePicks(tids, numRounds, season));

	await setGameAttributes({
		numDraftPicksCurrent: numRounds * tids.length,
	});
};

export default genOrderFantasy;
