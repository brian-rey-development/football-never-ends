import { clamp, last } from "@fne/kernel";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { getConsensusValue } from "./teamPerception.ts";
import type { FlatContractInfo } from "../../../common/types/contract.ts";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import { realGauss } from "../../../common/random.ts";

const QB_ELITE_VALUE = 75;
const QB_STARTER_VALUE = 50;

const getPositionFactor = (value: number, pos: string) => {
	if (pos !== "QB") {
		return 1;
	}
	if (value >= QB_ELITE_VALUE) {
		return 1.25;
	}
	return value >= QB_STARTER_VALUE ? 0.75 + ((value - 50) * 0.5) / 25 : 1;
};

// What the market pays for a value at a position, before the random part and the league limits
export const contractAmountForValue = (value: number, pos: string): number => {
	const baseFactor = g.get("salaryCapType") === "hard" ? 1.6 : 2;
	const factor = pos === "K" || pos === "P" ? baseFactor * 0.25 : baseFactor;
	const factor2 = getPositionFactor(value, pos);

	return (
		((factor2 * value) / 100 - 0.47) *
			factor *
			(g.get("maxContract") - g.get("minContract")) +
		g.get("minContract")
	);
};

const MIN_CONTRACT_BUFFER = 1.1;

const limitAmount = (amount: number, noLimit: boolean) => {
	if (noLimit) {
		// Well, at least keep it positive
		return Math.max(amount, 0);
	}
	if (amount < g.get("minContract") * MIN_CONTRACT_BUFFER) {
		return g.get("minContract");
	}
	return Math.min(amount, g.get("maxContract"));
};

/**
 * Generate a contract for a player.
 *
 * @memberOf core.player
 * @param {Object} ratings Player object. At a minimum, this must have one entry in the ratings array.
 * @param {boolean} randomizeExp If true, then it is assumed that some random amount of years has elapsed since the contract was signed, thus decreasing the expiration date. This is used when generating players in a new league.
 * @return {Object.<string, number>} Object containing two properties with integer values, "amount" with the contract amount in thousands of dollars and "exp" with the contract expiration year.
 */
const genContract = (
	p: PlayerWithoutKey,
	randomizeAmount: boolean = true,
	noLimit: boolean = false,
): FlatContractInfo => {
	let amount = contractAmountForValue(
		getConsensusValue(p),
		last(p.ratings).pos,
	);
	if (randomizeAmount) {
		amount *= clamp(realGauss(1, 0.1), 0, 2); // Randomize
	}

	return {
		amount: helpers.roundContract(limitAmount(amount, noLimit)),
		exp: g.get("season"),
	};
};

export default genContract;
