import { PHASE } from "../../../common/constants.ts";
import type {
	Negotiation,
	FlatContractInfo,
} from "../../../common/types/contract.ts";
import { range } from "../../../common/utils.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { getContractStartSeason } from "../../util/getContractStartSeason.ts";
import accept from "./accept.ts";

type ContractOption = {
	exp: number;
	years: number;
	amount: number;
	smallestAmount: boolean;
	disabledReason?: string;
};

const makeContractOption = (
	contractLength: number,
	startSeason: number,
): ContractOption => ({
	exp: startSeason + contractLength - 1,
	years: contractLength,
	amount: 0,
	smallestAmount: false,
});

// The option matching the desired contract gets its amount, or the shortest option if none matches
const buildOptions = (contract: FlatContractInfo) => {
	const startSeason = getContractStartSeason();
	let found: number | undefined;

	const allowedLengths = range(
		g.get("minContractLength"),
		g.get("maxContractLength") + 1,
	);

	const contractOptions = allowedLengths.map((contractLength, i) => {
		const contractOption = makeContractOption(contractLength, startSeason);

		if (contractOption.exp === contract.exp) {
			contractOption.amount = contract.amount;
			contractOption.smallestAmount = true;
			found = i;
		}

		return contractOption;
	});

	if (found === undefined) {
		contractOptions[0]!.amount = contract.amount;
		contractOptions[0]!.smallestAmount = true;
		found = 0;
	}

	return { contractOptions, found };
};

// From the desired contract, ask for more money for less or more years
const scaleAmounts = (
	contractOptions: ContractOption[],
	found: number,
	growthFactor: number,
) => {
	for (const [i, contractOption] of contractOptions.entries()) {
		const factor = 1 + Math.abs(found - i) * growthFactor;
		contractOption.amount = contractOptions[found]!.amount * factor;
		contractOption.amount =
			helpers.roundContract(contractOption.amount * 1000) / 1000;
	}
};

const isOptionPossible = (contractOption: ContractOption) => {
	if (contractOption.smallestAmount) {
		return true;
	}

	if (
		g.get("challengeNoFreeAgents") &&
		g.get("phase") !== PHASE.RESIGN_PLAYERS &&
		contractOption.amount * 1000 > g.get("minContract")
	) {
		return false;
	}

	return contractOption.amount * 1000 <= g.get("maxContract");
};

const disableUnacceptableOptions = async (
	negotiation: Negotiation,
	options: ContractOption[],
) => {
	for (const row of options) {
		const disabledReason = await accept({
			negotiation,
			amount: Math.round(row.amount * 1000),
			exp: row.exp,
			dryRun: true,
		});
		if (typeof disabledReason === "string") {
			row.disabledReason = disabledReason;
		}
	}
};

export const generateContractOptions = async (
	negotiation: Negotiation,
	contract: FlatContractInfo,
	ovr: number,
) => {
	let growthFactor = 0.15;

	// Modulate contract amounts based on last digit of ovr (add some deterministic noise)
	growthFactor += (ovr % 10) * 0.01 - 0.05;

	const { contractOptions, found } = buildOptions(contract);
	scaleAmounts(contractOptions, found, growthFactor);
	const possible = contractOptions.filter(isOptionPossible);

	await disableUnacceptableOptions(negotiation, possible);

	return possible;
};
