import helpers from "../../util/helpers.ts";
import type { PhaseReturn } from "../../../common/types/phase.ts";
import { idb } from "../../db/idb.ts";
import { PLAYER } from "../../../common/constants.ts";
import { getNumPlayersTradedAwayNormalizedAll } from "../player/getNumPlayersTradedAwayNormalized.ts";
import cancelAll from "../contractNegotiation/cancelAll.ts";
import ensureEnoughPlayers from "../freeAgents/ensureEnoughPlayers.ts";
import { normalizeContractDemands } from "../freeAgents/normalizeContractDemands.ts";
import addToFreeAgents from "../player/addToFreeAgents.ts";
import capCasualties from "../team/capCasualties.ts";

// For any players who were free agents last year too, reset numPlayersTradedAwayNormalized
const resetTradedAwayCounts = async () => {
	const numPlayersTradedAwayNormalized =
		await getNumPlayersTradedAwayNormalizedAll();
	const players = (
		await idb.cache.players.indexGetAll("playersByTid", PLAYER.FREE_AGENT)
	).filter((p) => p.yearsFreeAgent > 0);
	for (const p of players) {
		addToFreeAgents(p, numPlayersTradedAwayNormalized, "noContractToEnd");
	}
	await idb.cache.players.putAll(players);
};

const preparePool = async () => {
	// In case some weird situation results in games still in the schedule, clear them
	await idb.cache.schedule.clear();

	// Delete all current negotiations to resign players
	await cancelAll();

	// Before the demands are normalized, so the released players get priced with the rest of the pool
	await capCasualties();

	await ensureEnoughPlayers();
	await normalizeContractDemands({ type: "freeAgentsOnly" });
};

const newPhaseFreeAgency = async (): Promise<PhaseReturn> => {
	await preparePool();
	await resetTradedAwayCounts();

	return {
		redirect: {
			url: helpers.leagueUrl(["free_agents"]),
			text: "View free agents",
		},
		updateEvents: ["playerMovement"],
	};
};

export default newPhaseFreeAgency;
