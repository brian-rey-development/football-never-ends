import { PLAYER } from "../../../common/constants.ts";
import genPlayersWithoutSaving from "./genPlayersWithoutSaving.ts";
import { idb } from "../../db/idb.ts";
import type { Player, PlayerWithoutKey } from "../../../common/types/player.ts";
import college from "../college/index.ts";
import addRelatives from "../player/addRelatives.ts";
import updateValues from "../player/updateValues.ts";

function assertHasPid(p: PlayerWithoutKey): asserts p is Player {
	if (!("pid" in p)) {
		throw new Error("Player was not assigned a pid");
	}
}

const genPlayers = async (draftYear: number, forceScrubs?: boolean) => {
	if (college.draft.classComesFromCollege(draftYear)) {
		return;
	}

	const allDraftProspects = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.UNDRAFTED,
	);

	const existingPlayers = allDraftProspects.filter(
		(p) => p.draft.year === draftYear,
	);

	const players = await genPlayersWithoutSaving(
		draftYear,
		existingPlayers,
		forceScrubs,
	);

	if (college.draft.collegeFeedsDraft()) {
		await college.draft.moveToSmallSchools(players);
	}

	for (const p of players) {
		await idb.cache.players.add(p);

		// idb.cache.players.add will create the "pid" property, transforming PlayerWithoutKey to Player
		assertHasPid(p);
		await addRelatives(p);

		await updateValues(p);
	}
};

export default genPlayers;
