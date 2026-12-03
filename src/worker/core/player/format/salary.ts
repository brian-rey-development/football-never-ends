import { PHASE } from "../../../../common/constants.ts";
import { getCurrentContract } from "../../../../common/contracts.ts";
import type { Player } from "../../../../common/types/player.ts";
import type { PlayerSalaryRow } from "../../../../common/types/playerFormat.ts";
import type { SalaryRow } from "./types.ts";
import g from "../../../util/g.ts";
import { actualPhase } from "../../../util/actualPhase.ts";

type Contract = Player["contracts"][number];

type RowContext = {
	contract: Contract;
	remainingTid: number | undefined;
	season: number;
	phase: number;
};

// Team that will pay the rest of this contract, if any. For a contract that ended early, that's the team that released him, until it's fully paid.
const getRemainingTid = (
	contract: Contract,
	currentContract: Contract | undefined,
	p: Player,
) => {
	if (contract.endedEarly) {
		return contract.endedEarly.tid;
	}
	return contract === currentContract && p.tid >= 0 ? p.tid : undefined;
};

const getSalaryType = (
	rowSeason: number,
	season: number,
	phase: number,
): PlayerSalaryRow["type"] => {
	if (rowSeason < season || (rowSeason === season && phase > PHASE.PLAYOFFS)) {
		return "past";
	}
	if (
		rowSeason === season ||
		(rowSeason === season + 1 && phase > PHASE.PLAYOFFS)
	) {
		return "current";
	}
	return "future";
};

// After a contract ends, its later seasons only matter if they were paid or are still owed, like for a released player
const isIgnoredAfterEnd = (rowSeason: number, ctx: RowContext) => {
	const { endedEarly, payments } = ctx.contract;
	const endedBeforeSeason =
		endedEarly !== undefined && rowSeason > endedEarly.season;
	const hasPayments = payments.some((payment) => payment.season === rowSeason);
	return endedBeforeSeason && !hasPayments && ctx.remainingTid === undefined;
};

// After a player is released, only the team that released him pays this contract. Payments after a contract ended can only be from that, and while it's still owed, so is the season he was released in. Once it's fully paid, that season isn't labeled, since then it's unknown if the contract ended because he was released.
const isReleasedSeason = (rowSeason: number, contract: Contract) => {
	const { endedEarly } = contract;
	const endedBeforeSeason =
		endedEarly !== undefined && rowSeason > endedEarly.season;
	return (
		endedBeforeSeason ||
		(endedEarly?.tid !== undefined && rowSeason >= endedEarly.season)
	);
};

const getPayers = (
	contract: Contract,
	rowSeason: number,
): SalaryRow["payers"] => {
	const released = isReleasedSeason(rowSeason, contract);
	return contract.payments
		.filter((payment) => payment.season === rowSeason)
		.map((payment) => ({
			tid: payment.tid,
			amount: payment.amount,
			released,
		}));
};

// The team that still owes the rest of the contract pays whatever has not been paid yet
const addRemainingPayer = (
	payers: SalaryRow["payers"],
	{
		amount,
		paid,
		released,
		tid,
	}: { amount: number; paid: number; released: boolean; tid: number },
) => {
	const remaining = Math.max(0, amount - paid);
	const payer = payers.find((payer) => payer.tid === tid);
	if (payer) {
		payer.amount += remaining;
	} else {
		payers.push({ tid, amount: remaining, released });
	}
};

// For a contract that ended early with no team owing the rest of it, like when it was replaced by a new contract during the season, nobody will pay the rest, so like for past seasons only what was already paid counts
const isOnlyPaid = (type: PlayerSalaryRow["type"], ctx: RowContext) =>
	type === "past" ||
	(ctx.contract.endedEarly !== undefined && ctx.remainingTid === undefined);

const sumPayers = (payers: SalaryRow["payers"]) =>
	Math.sumPrecise(payers.map((payer) => payer.amount));

const addRemaining = (
	payers: SalaryRow["payers"],
	rowSeason: number,
	amount: number,
	{ contract, remainingTid }: RowContext,
) => {
	if (remainingTid !== undefined) {
		const released = isReleasedSeason(rowSeason, contract);
		const paid = sumPayers(payers);
		addRemainingPayer(payers, { amount, paid, released, tid: remainingTid });
	}
};

// Nothing is returned when nothing was paid, like for an expiring contract in a league created after the season ended
const getSalaryRow = (
	{ season, amount: contractAmount }: { season: number; amount: number },
	ctx: RowContext,
): SalaryRow | undefined => {
	if (isIgnoredAfterEnd(season, ctx)) {
		return;
	}
	const type = getSalaryType(season, ctx.season, ctx.phase);
	const payers = getPayers(ctx.contract, season);
	const onlyPaid = isOnlyPaid(type, ctx);
	if (onlyPaid && payers.length === 0) {
		return;
	}
	const amount = onlyPaid ? sumPayers(payers) : contractAmount;
	if (!onlyPaid) {
		addRemaining(payers, season, contractAmount, ctx);
	}
	payers.sort((a, b) => b.amount - a.amount);
	return { amount, season, type, payers };
};

const getContractRows = (contract: Contract, ctx: RowContext) =>
	contract.amounts
		.map((amount, i) =>
			getSalaryRow({ season: contract.start + i, amount }, ctx),
		)
		.filter((row) => row !== undefined);

// One row for each season of each contract, in thousands of dollars. For past seasons, the amount is what was paid. For current and future seasons, it's the contract amount.
export const getSalaryRows = (p: Player) => {
	const season = g.get("season");
	const phase = actualPhase();
	const currentContract = getCurrentContract(p);

	return p.contracts.flatMap((contract) => {
		const remainingTid = getRemainingTid(contract, currentContract, p);
		return getContractRows(contract, { contract, remainingTid, season, phase });
	});
};

// Total of all salaries, past and future, in thousands of dollars. Pass salaryRows if they were already computed.
export const getSalariesTotal = (
	p: Player,
	salaryRows: SalaryRow[] = getSalaryRows(p),
) => {
	return Math.sumPrecise(salaryRows.map((row) => row.amount));
};
