import { PLAYER } from "../../../common/constants.ts";
import { getCurrentContract } from "../../../common/contracts.ts";
import type { ContractEndedEarly } from "../../../common/types/contract.ts";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import g from "../../util/g.ts";
import {
	endContract,
	isContractFullyPaid,
	setContractDemandFromCurrentContract,
	updateOwedByTids,
} from "../contract/index.ts";

// If his contract is not fully paid yet, it ends. This is the team that released him, which still owes the rest of it, or undefined if nobody owes it, like when his team is removed from the league. Console scripts from before this was a parameter also get undefined.
//
// "noContractToEnd" is the caller saying he has no unpaid contract, like a player whose contract expired or who is already a free agent. It throws if he has one anyway.
type ReleasedBy = number | undefined | "noContractToEnd";

const endContractEarly = (
	p: PlayerWithoutKey,
	contract: NonNullable<ReturnType<typeof getCurrentContract>>,
	releasedByTid: ReleasedBy,
) => {
	if (releasedByTid === "noContractToEnd") {
		throw new Error(
			`Contract for ${p.firstName} ${p.lastName} (pid ${p.pid}) is not fully paid, so it needs a reason to end`,
		);
	}

	const season = g.get("season");
	const phase = g.get("phase");
	const endedEarly: ContractEndedEarly =
		releasedByTid === undefined
			? { season, phase }
			: { season, phase, tid: releasedByTid };
	endContract(contract, endedEarly);
	updateOwedByTids(p);
};

/**
 * Adds player to the free agents list.
 *
 * This should be THE ONLY way that players are added to the free agents list.
 *
 * numPlayersTradedAwayNormalized is spread because addToFreeAgents is often called in a loop, with it calculated once up front. The truthiness check is for console scripts from before it was a required parameter.
 *
 * @memberOf core.player
 * @param {Object} p Player object.
 */
const addToFreeAgents = (
	p: PlayerWithoutKey,
	numPlayersTradedAwayNormalized: Record<number, number>,
	releasedByTid: ReleasedBy,
) => {
	const contract = getCurrentContract(p);
	// Free agents always have a contract demand. This is based on his contract, so it's before his contract ends, so he has no current contract as a free agent
	setContractDemandFromCurrentContract(p);
	if (contract && !isContractFullyPaid(contract)) {
		endContractEarly(p, contract, releasedByTid);
	}

	p.tid = PLAYER.FREE_AGENT;
	p.numDaysFreeAgent = 0;
	p.ptModifier = 1;

	p.numPlayersTradedAwayNormalized = numPlayersTradedAwayNormalized
		? { ...numPlayersTradedAwayNormalized }
		: undefined;
};

export default addToFreeAgents;
