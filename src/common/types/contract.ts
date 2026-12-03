import type { PlayerInjury } from "@fne/football";
import type { Phase } from "./phase.ts";

export type Negotiation = {
	pid: number;
	tid: number;
	resigning: boolean;
};

// A flat contract, the same amount every season through exp. This is used for contract demands (what a player is asking for), and for snapshots of contracts in events and trades. Signed contracts are Contract objects in p.contracts.
export type FlatContractInfo = {
	amount: number;
	exp: number;
	rookie?: true; // If present, this is (or signing it would make) a rookie contract. Could be either a rookie scale auto sign, or negotiated.
};

// "unknown" is for contracts where the type can't be determined, like contracts migrated from before contracts were tracked, or a rookie contract with an extension merged into it.
export type ContractType = "rookie" | "reSign" | "freeAgent" | "unknown";

type ContractPayment = {
	season: number;
	tid: number; // PLAYER.DOES_NOT_EXIST if unknown, like for payments migrated from before contracts were tracked
	amount: number;
};

// When a contract ended before it was fully paid, like when a player retires or is released. Why it ended is tracked elsewhere, like p.retiredYear or a "release" event.
export type ContractEndedEarly = {
	season: number;
	phase: Phase;

	// Team that released the player, which still owes the rest of the contract. Deleted once the contract is fully paid, so p.owedByTids only has teams that still owe something. After that, payments say which team paid.
	tid?: number;
};

export type Contract = {
	type: ContractType;

	// The "freeAgent" or "reSigned" event for this signing, which says when and by which team it was signed. Undefined if there is none, like for rookie contracts (see p.draft instead), real players' contracts, contracts that came with a league file or imported player, and contracts created in Customize Player. The event can also be missing if old events were deleted.
	eid?: number;

	start: number; // First season paid
	amounts: number[]; // One per season, so exp = start + amounts.length - 1
	payments: ContractPayment[]; // Actually paid, added to every game
	endedEarly?: ContractEndedEarly;

	// Last season whose salary is still owed if the player is released, see contractGuarantees.ts. Undefined means fully guaranteed.
	guaranteedThrough?: number;
};

export type ContractInfo = {
	pid: number;
	firstName: string;
	lastName: string;
	skills: string[];
	pos: string;
	injury: PlayerInjury;
	jerseyNumber: string | undefined;
	amount: number; // Current amount, as counted in payroll
	exp: number;

	// Amount for each season, starting with start
	start: number;
	amounts: number[];

	released: boolean;
	watch: number;
};
