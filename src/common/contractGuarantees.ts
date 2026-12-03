import { clamp01, mean } from "@fne/kernel";
import { getContractAmount, getContractExp } from "./contracts.ts";
import type { Contract, ContractType } from "./types/contract.ts";

// NFL salaries are mostly not guaranteed: a released player's team keeps paying only the guaranteed seasons, and the rest comes off its cap. A contract without guaranteedThrough is fully guaranteed, which is how every contract worked before and how existing leagues keep working.

const BASE_SHARE = 0.15;
const STAR_SHARE = 0.5;
const ROUND_TWO = 2;

export type GuaranteeInput = {
	type: ContractType;
	start: number;
	amounts: number[];
	// Only for rookie contracts
	draftRound?: number;
	minContract: number;
	maxContract: number;
};

// First-round picks are fully guaranteed, second-rounders for two seasons and later picks not at all
const rookieGuaranteedThrough = (
	start: number,
	exp: number,
	round: number | undefined,
) => {
	if (round === 1) {
		return exp;
	}
	return round === ROUND_TWO ? Math.min(exp, start + 1) : start - 1;
};

// A star's deal guarantees most of its early seasons, a minimum deal almost none
const veteranGuaranteedThrough = (input: GuaranteeInput, exp: number) => {
	const span = Math.max(1, input.maxContract - input.minContract);
	const share = clamp01(
		((mean(input.amounts) ?? Number.NaN) - input.minContract) / span,
	);
	const years = Math.round(
		input.amounts.length * (BASE_SHARE + STAR_SHARE * share),
	);
	return Math.min(exp, input.start + years - 1);
};

// Last season whose salary is guaranteed, which is before start when nothing is
export const guaranteedThroughFor = (input: GuaranteeInput) => {
	const exp = getContractExp(input);
	return input.type === "rookie"
		? rookieGuaranteedThrough(input.start, exp, input.draftRound)
		: veteranGuaranteedThrough(input, exp);
};

type GuaranteedContract = Pick<
	Contract,
	"start" | "amounts" | "guaranteedThrough"
>;

export const isFullyGuaranteed = (contract: GuaranteedContract) =>
	contract.guaranteedThrough === undefined ||
	contract.guaranteedThrough >= getContractExp(contract);

// Last season a team still owes after releasing the player now, so a contract with nothing guaranteed left is owed through the season before
export const owedThroughOnRelease = (
	contract: GuaranteedContract,
	startSeason: number,
) =>
	isFullyGuaranteed(contract)
		? getContractExp(contract)
		: Math.max(contract.guaranteedThrough!, startSeason - 1);

// Nothing of the contract is guaranteed, so the team can cut the player without owing a season
// Only a contract with a live guarantee owes anything when a just-drafted rookie is cut, so legacy rookie deals from before guarantees stay free to cut
export const guaranteesSomething = (contract: GuaranteedContract) =>
	contract.guaranteedThrough !== undefined &&
	contract.guaranteedThrough >= contract.start;

// A release before the first game of a season can still free it, but once a payment for it has been made that season's salary is owed whatever was guaranteed
export const lockSeasonInProgress = <
	T extends GuaranteedContract & Pick<Contract, "payments">,
>(
	contract: T,
	season: number,
): T => {
	const paid = contract.payments.some((row) => row.season === season);
	if (!paid || contract.guaranteedThrough === undefined) {
		return contract;
	}
	return {
		...contract,
		guaranteedThrough: Math.max(contract.guaranteedThrough, season),
	};
};

// What releasing the player now would take off this season's payroll
export const capSavingsOnRelease = (
	contract: GuaranteedContract,
	season: number,
) =>
	owedThroughOnRelease(contract, season) >= season
		? 0
		: (getContractAmount(contract, season) ?? 0);

// Guaranteed money still owed from this season on, which becomes dead money on release
export const deadMoneyOnRelease = (
	contract: GuaranteedContract,
	season: number,
) => {
	const last = owedThroughOnRelease(contract, season);
	let total = 0;
	for (let s = season; s <= last; s++) {
		total += getContractAmount(contract, s) ?? 0;
	}
	return total;
};
