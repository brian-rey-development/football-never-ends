import { idb } from "../../db/idb.ts";
import type { TradeTeams } from "../../../common/types/trade.ts";
import isUntradable from "./isUntradable.ts";

type TradeTeam = TradeTeams[number];

// Older saved trades can lack the excluded lists
const ensureExcludedLists = (t: TradeTeam) => {
	t.dpidsExcluded ??= [];
	t.pidsExcluded ??= [];
};

const keepValidPlayers = async (t: TradeTeam) => {
	const players = await idb.cache.players.indexGetAll("playersByTid", t.tid);

	// Also, make sure player is not untradable
	const pids = players
		.filter((p) => !isUntradable(p).untradable)
		.map((p) => p.pid);
	t.pids = pids.filter((pid) => t.pids.includes(pid));
	t.pidsExcluded = pids.filter((pid) => t.pidsExcluded.includes(pid));
};

const keepValidDraftPicks = async (t: TradeTeam) => {
	const draftPicks = await idb.cache.draftPicks.indexGetAll(
		"draftPicksByTid",
		t.tid,
	);
	const dpids = draftPicks.map((dp) => dp.dpid);
	t.dpids = dpids.filter((dpid) => t.dpids.includes(dpid));
	t.dpidsExcluded = dpids.filter((dpid) => t.dpidsExcluded.includes(dpid));
};

/**
 * Validates that players are allowed to be traded and updates the database.
 *
 * If any of the player IDs submitted do not correspond with the two teams that are trading, they will be ignored.
 *
 * @memberOf core.trade
 * @param {Array.<Object>} teams Array of objects containing the assets for the two teams in the trade. The first object is for the user's team and the second is for the other team. Values in the objects are tid (team ID), pids (player IDs) and dpids (draft pick IDs).
 * @return {Promise.<Array.<Object>>} Resolves to an array that's the same as the input, but with invalid entries removed.
 */
const updatePlayers = async (teams: TradeTeams): Promise<TradeTeams> => {
	// Make sure each entry in teams has pids and dpids that actually correspond to the correct tid
	for (const t of teams) {
		ensureExcludedLists(t);
		await keepValidPlayers(t);
		await keepValidDraftPicks(t);
	}

	await idb.cache.trade.put({
		rid: 0,
		teams,
	});
	return teams;
};

export default updatePlayers;
