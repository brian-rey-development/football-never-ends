import { clamp } from "@fne/kernel";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { getContractStartSeason } from "../../util/getContractStartSeason.ts";
import { getContractDemand } from "../contract/index.ts";
import type { Player } from "../../../common/types/player.ts";

// After the season has already started, free agents ask for a short contract. Very cheap players ask for the shortest possible contract, everyone else asks for an extra season.
export const getInSeasonContractExp = (
	amount: number,
	contractStartSeason: number,
) => {
	if (amount < 1.34 * g.get("minContract")) {
		return contractStartSeason;
	}

	return contractStartSeason + 1;
};

type DemandFloors = {
	minContract: number;
	contractStartSeason: number;
	minContractExp: number;
};

const getDemandFloors = (): DemandFloors => {
	const contractStartSeason = getContractStartSeason();
	return {
		minContract: g.get("minContract"),
		contractStartSeason,
		minContractExp: contractStartSeason + g.get("minContractLength") - 1,
	};
};

const getDemandDecrease = () => {
	const baseAmount = 50 * Math.sqrt(g.get("maxContract") / 20000);

	// 82 is purposely not defaultGameAttributes.numGames so it works across basketball and football
	const factor =
		g.get("phase") !== PHASE.FREE_AGENCY ? 82 / g.get("numGames") : 1;
	return clamp(baseAmount * factor, baseAmount, Infinity);
};

const lowerContractDemand = (p: Player, floors: DemandFloors) => {
	const { minContract, contractStartSeason, minContractExp } = floors;
	const contractDemand = getContractDemand(p);
	contractDemand.amount -= getDemandDecrease();
	contractDemand.amount = helpers.roundContract(contractDemand.amount);
	if (contractDemand.amount < minContract) {
		contractDemand.amount = minContract;
	}
	if (g.get("phase") !== PHASE.FREE_AGENCY) {
		contractDemand.exp = getInSeasonContractExp(
			contractDemand.amount,
			contractStartSeason,
		);
	}
	if (contractDemand.exp < minContractExp) {
		contractDemand.exp = minContractExp;
	}
};

const healFreeAgent = (p: Player) => {
	if (g.get("phase") <= PHASE.PLAYOFFS) {
		if (p.injury.gamesRemaining > 0) {
			p.injury.gamesRemaining -= 1;
		} else {
			p.injury = {
				type: "Healthy",
				gamesRemaining: 0,
			};
		}
	}
};

/**
 * Decrease contract demands for all free agents.
 *
 * This is called after each day in the regular season, as free agents become more willing to take smaller contracts.
 *
 * @memberOf core.freeAgents
 * @return {Promise}
 */
const decreaseDemands = async () => {
	const players = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.FREE_AGENT,
	);

	const floors = getDemandFloors();

	for (const p of players) {
		lowerContractDemand(p, floors);

		// Free agents' resistance to signing decays after every regular season game
		p.numDaysFreeAgent += 1;

		// Also, heal.
		healFreeAgent(p);
	}

	await idb.cache.players.putAll(players);
};

export default decreaseDemands;
