import { capSavingsOnRelease } from "../../common/contractGuarantees.ts";
import {
	getContractAmount,
	getContractExp,
	getCurrentContract,
} from "../../common/contracts.ts";
import type { Contract } from "../../common/types/contract.ts";
import type { Player } from "../../common/types/player.ts";
import { getContractForRelease } from "../core/contract/index.ts";
import getDepthPlayers from "../core/team/getDepthPlayers.ts";
import { idb } from "../db/idb.ts";
import { getPayrollSeason } from "../util/getPayrollSeason.ts";
import { startersAt } from "./footballProfile/estimates.ts";

const THOUSANDS = 1000;
const NOT_DEPTH_POSITIONS = new Set(["KR", "PR"]);

export type ContractOutlook = {
	expiring: number;
	expiringStarters: number;
	// Millions of this season's payroll that comes off when the expiring contracts end
	expiringAmount: number;
	// Millions of next season's cap that releasing every backup now would free, after dead money
	reserveSavings: number;
};

const starterPids = (depth: Record<string, Player[]>): ReadonlySet<number> =>
	new Set(
		Object.entries(depth)
			.filter(([pos]) => !NOT_DEPTH_POSITIONS.has(pos))
			.flatMap(([pos, players]) =>
				players.slice(0, startersAt(pos)).map((p) => p.pid),
			),
	);

const expiringShare = (contract: Contract, starter: boolean, season: number) =>
	getContractExp(contract) === season
		? {
				expiring: 1,
				expiringStarters: Number(starter),
				expiringAmount: (getContractAmount(contract, season) ?? 0) / THOUSANDS,
			}
		: { expiring: 0, expiringStarters: 0, expiringAmount: 0 };

const reserveShare = (contract: Contract, starter: boolean, season: number) =>
	starter
		? 0
		: capSavingsOnRelease(getContractForRelease(contract), season + 1) /
			THOUSANDS;

const EMPTY: ContractOutlook = {
	expiring: 0,
	expiringStarters: 0,
	expiringAmount: 0,
	reserveSavings: 0,
};

const add = (
	total: ContractOutlook,
	p: Player,
	starters: ReadonlySet<number>,
) => {
	const contract = getCurrentContract(p);
	if (!contract) {
		return total;
	}
	const season = getPayrollSeason();
	const starter = starters.has(p.pid);
	const expiring = expiringShare(contract, starter, season);
	return {
		expiring: total.expiring + expiring.expiring,
		expiringStarters: total.expiringStarters + expiring.expiringStarters,
		expiringAmount: total.expiringAmount + expiring.expiringAmount,
		reserveSavings:
			total.reserveSavings + reserveShare(contract, starter, season),
	};
};

// What a general manager reads first about a payroll: who is about to leave, how much that frees, and what cutting the reserves would save
export const getContractOutlook = async (
	tid: number,
): Promise<ContractOutlook> => {
	const [team, players] = await Promise.all([
		idb.cache.teams.get(tid),
		idb.cache.players.indexGetAll("playersByTid", tid),
	]);
	const starters = starterPids(
		team?.depth ? getDepthPlayers(team.depth, players) : {},
	);
	return players.reduce((total, p) => add(total, p, starters), EMPTY);
};
