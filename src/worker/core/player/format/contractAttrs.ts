import { getCurrentContract } from "../../../../common/contracts.ts";
import type { FormattedContract } from "../../../../common/types/playerFormat.ts";
import type { Player } from "../../../../common/types/player.ts";
import g from "../../../util/g.ts";
import { getPayrollSeason } from "../../../util/getPayrollSeason.ts";
import {
	getContractSummary,
	getRemainingContractSeasons,
	isFlatContract,
} from "../../contract/index.ts";
import type { SalaryRow } from "./types.ts";

type PeriodOptions = {
	season: number | undefined;
	seasonRange: [number, number] | undefined;
};

const THOUSANDS_PER_MILLION = 1000;

const inPeriod = (row: SalaryRow, { season, seasonRange }: PeriodOptions) =>
	seasonRange === undefined
		? row.season === season || season === undefined
		: row.season >= seasonRange[0] && row.season <= seasonRange[1];

/** Salary paid in the seasons asked for, in millions of dollars. */
export const getSalaryInPeriod = (rows: SalaryRow[], period: PeriodOptions) => {
	let total = 0;
	for (const row of rows) {
		if (inPeriod(row, period)) {
			total += row.amount / THOUSANDS_PER_MILLION;
		}
	}
	return total;
};

// Only the seasons from the payroll season on, which is what amount and exp describe. That also means a contract whose different amounts were all in past seasons is now flat.
const getRemainingSeasons = (p: Player) => {
	const currentContract = getCurrentContract(p);
	if (!currentContract) {
		return;
	}

	const remaining = getRemainingContractSeasons(
		currentContract,
		getPayrollSeason(),
	);
	if (isFlatContract(remaining)) {
		return;
	}

	return remaining.amounts.map((amount, i) => ({
		season: remaining.start + i,
		amount: amount / THOUSANDS_PER_MILLION,
	}));
};

/** The contract the player has now, in millions of dollars. Contract demands are always flat. */
export const getCurrentContractAttr = (p: Player): FormattedContract => {
	// No contract for a retired player, since showing his old one would look like he's still being paid
	const summary = getContractSummary(p) ?? {
		amount: 0,
		exp: g.get("season"),
	};
	const contract: FormattedContract = {
		...summary,
		amount: summary.amount / THOUSANDS_PER_MILLION,
	};

	const remainingSeasons = getRemainingSeasons(p);
	if (remainingSeasons) {
		contract.remainingSeasons = remainingSeasons;
	}
	return contract;
};
