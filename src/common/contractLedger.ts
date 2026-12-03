import { isFullyGuaranteed } from "./contractGuarantees.ts";
import { getContractExp } from "./contracts.ts";
import type { LedgerRow } from "@fne/football";
import type { Contract } from "./types/contract.ts";

const lastGuaranteed = (contract: Contract) =>
	isFullyGuaranteed(contract)
		? getContractExp(contract)
		: contract.guaranteedThrough!;

const payerOf = (contract: Contract, season: number, fallback: number) =>
	contract.payments.find((payment) => payment.season === season)?.tid ??
	fallback;

const releasedRow = (
	contract: Contract,
	season: number,
	amount: number,
): LedgerRow | undefined => {
	const ended = contract.endedEarly!;
	if (season > lastGuaranteed(contract)) {
		return undefined;
	}
	const tid = ended.tid ?? payerOf(contract, season, -1);
	return tid < 0 ? undefined : { season, tid, amount, kind: "dead" };
};

const activeKind = (contract: Contract, season: number, now: number) => {
	if (season < now) {
		return "paid";
	}
	return season <= lastGuaranteed(contract) ? "guaranteed" : "open";
};

const rowOf = (
	contract: Contract,
	season: number,
	player: { tid: number; now: number },
): LedgerRow | undefined => {
	const amount = contract.amounts[season - contract.start]!;
	if (contract.endedEarly && season > contract.endedEarly.season) {
		return contract.endedEarly.tid === undefined && season >= player.now
			? undefined
			: releasedRow(contract, season, amount);
	}
	return {
		season,
		tid: payerOf(contract, season, player.tid),
		amount,
		kind: activeKind(contract, season, player.now),
	};
};

// Every season of every contract a player has signed, oldest first. A season after a release counts only while its salary was guaranteed, since the rest came off the books; a retirement owes nothing more
export const contractLedger = (
	contracts: readonly Contract[],
	player: { tid: number; now: number },
): LedgerRow[] =>
	contracts
		.flatMap((contract) =>
			contract.amounts.map((_, i) =>
				rowOf(contract, contract.start + i, player),
			),
		)
		.filter((row): row is LedgerRow => row !== undefined && row.amount > 0)
		.toSorted((a, b) => a.season - b.season);
