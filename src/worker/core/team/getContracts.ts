import { idb } from "../../db/idb.ts";
import type { Contract, ContractInfo } from "../../../common/types/contract.ts";
import type { Player } from "../../../common/types/player.ts";
import { last } from "@fne/kernel";
import {
	getContractExp,
	getCurrentContract,
} from "../../../common/contracts.ts";
import { getOwedContracts, getPayrollAmount } from "../contract/index.ts";

const getPlayerInfo = (p: Player) => {
	const { pos, skills } = last(p.ratings);
	return {
		firstName: p.firstName,
		lastName: p.lastName,
		skills,
		pos,
		injury: p.injury,
		watch: p.watch ?? 0,
	};
};

const toContractInfo = (
	p: Player,
	contract: Contract,
	rest: { jerseyNumber: string | undefined; released: boolean },
): ContractInfo => ({
	pid: p.pid,
	...getPlayerInfo(p),
	jerseyNumber: rest.jerseyNumber,
	amount: getPayrollAmount(contract),
	exp: getContractExp(contract),
	start: contract.start,
	amounts: contract.amounts,
	released: rest.released,
});

// Players who haven't signed yet, like some draft picks, don't count until they sign.
const getRosterContracts = async (tid: number) => {
	const players = await idb.cache.players.indexGetAll("playersByTid", tid);
	return players.flatMap((p) => {
		const contract = getCurrentContract(p);
		if (!contract) {
			return [];
		}
		const jerseyNumber = p.stats.at(-1)?.jerseyNumber;
		return [toContractInfo(p, contract, { jerseyNumber, released: false })];
	});
};

/**
 * Gets all the contracts a team owes.
 *
 * This includes contracts for players who have been released but are still owed money.
 *
 * @memberOf core.team
 * @param {number} tid Team ID.
 * @returns {Promise.Array} Array of objects containing contract information.
 */
const getContracts = async (tid: number): Promise<ContractInfo[]> => {
	const roster = await getRosterContracts(tid);

	// Then, any released players still owed money
	const owed = await getOwedContracts(tid);
	return [
		...roster,
		...owed.map(({ p, contract }) =>
			toContractInfo(p, contract, { jerseyNumber: undefined, released: true }),
		),
	];
};

export default getContracts;
