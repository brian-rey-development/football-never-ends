import { PHASE, PLAYER } from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { PhaseReturn } from "../../../common/types/phase.ts";
import type { Player } from "../../../common/types/player.ts";
import { cancelReleasedContracts } from "../contract/index.ts";
import cancelAll from "../contractNegotiation/cancelAll.ts";
import genOrderFantasy from "../draft/genOrderFantasy.ts";
import setGameAttributes from "../league/setGameAttributes.ts";

// Protect draft prospects from being included in this
const protectDraftProspects = async () => {
	const playersUndrafted = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.UNDRAFTED,
	);

	for (const p of playersUndrafted) {
		p.tid = PLAYER.UNDRAFTED_FANTASY_TEMP;
	}
	await idb.cache.players.putAll(playersUndrafted);
};

// Delete empty stats row in preseason
const deleteEmptyStatsRow = (p: Player) => {
	const lastStats = p.stats.at(-1);
	if (lastStats && lastStats.season === g.get("season") && lastStats.gp === 0) {
		p.stats.pop();
	}
};

// Make all players draftable
const makeAllPlayersDraftable = async () => {
	const players = await idb.cache.players.indexGetAll("playersByTid", [
		PLAYER.FREE_AGENT,
		Infinity,
	]);

	for (const p of players) {
		p.tid = PLAYER.UNDRAFTED;
		if (g.get("phase") === PHASE.PRESEASON) {
			deleteEmptyStatsRow(p);
		}
	}
	await idb.cache.players.putAll(players);
};

// Return traded draft picks to original teams
const returnTradedDraftPicks = async () => {
	const draftPicks = (await idb.cache.draftPicks.getAll()).filter(
		(dp) => dp.tid !== dp.originalTid,
	);

	for (const dp of draftPicks) {
		dp.tid = dp.originalTid;
	}
	await idb.cache.draftPicks.putAll(draftPicks);
};

const newPhaseFantasyDraft = async (
	conditions: Conditions,
	tids: number[],
): Promise<PhaseReturn> => {
	local.fantasyDraftResults = [];
	await cancelAll();
	await genOrderFantasy(tids);
	await setGameAttributes({
		nextPhase: g.get("phase"),
	});
	await cancelReleasedContracts();

	await protectDraftProspects();
	await makeAllPlayersDraftable();
	await returnTradedDraftPicks();

	return {
		updateEvents: ["playerMovement"],
	};
};

export default newPhaseFantasyDraft;
