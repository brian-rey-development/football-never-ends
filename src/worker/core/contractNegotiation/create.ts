import { PLAYER } from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import * as sim from "../../util/sim.ts";
import type { Player } from "../../../common/types/player.ts";
import { canSignFreeAgentsInPhase } from "../../../common/transactionPhases.ts";
import playerMoodInfo from "../player/moodInfo.ts";

const getPhaseError = () => {
	if (sim.isActive()) {
		return "You cannot initiate a new negotiation while game simulation is in progress.";
	}

	if (g.get("phase") < 0) {
		return "You're not allowed to sign free agents now.";
	}
};

const getRefusalError = async (p: Player, tid: number) => {
	const moodInfo = await playerMoodInfo(p, tid);
	if (!moodInfo.willing) {
		return `<a href="${helpers.leagueUrl(["player", p.pid])}">${
			p.firstName
		} ${p.lastName}</a> refuses to sign with you, no matter what you offer.`;
	}
};

/**
 * Start a new contract negotiation with a player.
 *
 * @memberOf core.contractNegotiation
 * @param {number} pid An integer that must correspond with the player ID of a free agent.
 * @param {boolean} resigning Set to true if this is a negotiation for a contract extension, which will allow multiple simultaneous negotiations. Set to false otherwise.
 * @param {number=} tid Team ID the contract negotiation is with. This only matters for Multi Team Mode. If undefined, defaults to g.get("userTid").
 * @return {Promise.<string=>)} If an error occurs, resolve to a string error message.
 */
const create = async (
	pid: number,
	resigning: boolean,
	tid: number = g.get("userTid"),
) => {
	if (!resigning && !canSignFreeAgentsInPhase(g.get("phase"))) {
		return "You're not allowed to sign free agents now.";
	}

	const phaseError = getPhaseError();
	if (phaseError) {
		return phaseError;
	}

	const p = await idb.cache.players.get(pid);
	if (!p) {
		throw new Error("Invalid pid");
	}

	if (p.tid !== PLAYER.FREE_AGENT) {
		return `${p.firstName} ${p.lastName} is not a free agent.`;
	}

	const refusalError = resigning ? undefined : await getRefusalError(p, tid);
	if (refusalError) {
		return refusalError;
	}

	return { pid, tid, resigning };
};

export default create;
