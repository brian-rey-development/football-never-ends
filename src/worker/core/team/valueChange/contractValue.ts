import { getCurrentContract } from "../../../../common/contracts.ts";
import { PHASE } from "../../../../common/constants.ts";
import { contractToSummary } from "../../contract/index.ts";
import { getContractStartSeason } from "../../../util/getContractStartSeason.ts";
import g from "../../../util/g.ts";
import type { Player } from "../../../../common/types/player.ts";
import type { FlatContractInfo } from "../../../../common/types/contract.ts";

const MIN_VALUE = -1;
const MAX_VALUE = 3;
const requireContract = (p: Player) => {
	const contract = getCurrentContract(p);
	if (!contract) {
		throw new Error(
			`No contract or contract demand for ${p.firstName} ${p.lastName} (pid ${p.pid})`,
		);
	}
	return contract;
};

// Like getContractSummary, but for a contract that has different amounts in different seasons, amount is the average of the remaining seasons
export const getContractForValuation = (p: Player) => {
	if (p.contractDemand) {
		return p.contractDemand;
	}

	const contract = requireContract(p);
	const summary = contractToSummary(contract);
	const remainingAmounts = contract.amounts.slice(
		Math.max(0, getContractStartSeason() - contract.start),
	);
	if (remainingAmounts.length > 0) {
		summary.amount =
			Math.sumPrecise(remainingAmounts) / remainingAmounts.length;
	}
	return summary;
};

const isExpiringContract = (exp: number) => {
	const season = g.get("season");
	return (
		exp === season || (g.get("phase") > PHASE.PLAYOFFS && exp === season + 1)
	);
};

const getContractSlope = () => {
	const salaryCap = g.get("salaryCap");
	return (
		(g.get("maxContract") / salaryCap - g.get("minContract") / salaryCap) /
		(MAX_VALUE - MIN_VALUE)
	);
};

export const getContractValue = (
	contract: FlatContractInfo,
	normalizedValue: number,
) => {
	// Don't care about expiring contracts
	if (isExpiringContract(contract.exp)) {
		return 0;
	}

	const expectedAmount = getContractSlope() * (normalizedValue - MIN_VALUE);
	const contractValue = expectedAmount - contract.amount / g.get("salaryCap");

	// Don't let contract value exceed 0.1, it's just a small boost or a big penalty
	return Math.min(contractValue, 0.1);
};
