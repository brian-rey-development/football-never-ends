import { idb } from "../../db/idb.ts";
import { ensureExecutivesSafely } from "../executive/gm/index.ts";
import g from "../../util/g.ts";
import { toUI } from "../../util/toUI.ts";
import deleteUnreadMessages from "./deleteUnreadMessages.ts";
import { PHASE } from "../../../common/constants.ts";
import setGameAttributes from "../league/setGameAttributes.ts";
import updateMeta from "../league/updateMeta.ts";

// +3 is the same as +2 when staring a new league, since this happens at the end of a season
const getGracePeriodEnd = () => {
	const gracePeriodSeasons = g.get("phase") >= PHASE.PLAYOFFS ? 3 : 2;
	return g.get("season") + gracePeriodSeasons;
};

const resetOwnerMood = async (tid: number) => {
	const teamSeason = await idb.cache.teamSeasons.indexGet(
		"teamSeasonsByTidSeason",
		[tid, g.get("season")],
	);
	if (teamSeason) {
		teamSeason.ownerMood = { money: 0, playoffs: 0, wins: 0 };
		await idb.cache.teamSeasons.put(teamSeason);
	}
};

const switchTo = async (tid: number, tids?: number[]) => {
	const prevTid = g.get("userTid");

	await setGameAttributes({
		gameOver: false,
		userTid: tid,
		userTids: tids ?? [tid],
		gracePeriodEnd: getGracePeriodEnd(),
		otherTeamsWantToHire: false,
	});

	await updateMeta();
	await ensureExecutivesSafely();
	// Reset prev and next team mood. Prev handles exporting and then importing with a new team. And next makes sure the new team is always 0 mood.
	await resetOwnerMood(prevTid);
	await resetOwnerMood(tid);

	await deleteUnreadMessages();
	await toUI("realtimeUpdate", [["leagues"]]);
};

export default switchTo;
