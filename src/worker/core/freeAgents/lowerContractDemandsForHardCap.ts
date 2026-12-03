import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import getPayroll from "../team/getPayroll.ts";

type DemandHolder = { amount: number };

// Lowers every demand one step toward the min contract, and returns whether any could be lowered
const lowerDemandsOneStep = (
	contractDemands: DemandHolder[],
	minContract: number,
	state: { payroll: number },
) => {
	let foundAny = false;
	for (const contractDemand of contractDemands) {
		if (contractDemand.amount >= minContract + 10) {
			state.payroll -= 10;
			contractDemand.amount -= 10;
			foundAny = true;
		} else if (contractDemand.amount > minContract) {
			state.payroll -= contractDemand.amount - minContract;
			contractDemand.amount = minContract;
			foundAny = true;
		}
	}
	return foundAny;
};

const getTeamDemands = (
	players: Pick<PlayerWithoutKey, "contractDemand" | "tid">[],
	tid: number,
) =>
	players
		.filter((p) => p.tid === tid)
		.map((p) => p.contractDemand)
		.filter((contractDemand) => contractDemand !== undefined);

// Whether the team ends up under the cap
const lowerTeamDemandsUnderCap = async (
	tid: number,
	players: Pick<PlayerWithoutKey, "contractDemand" | "tid">[],
) => {
	const minContract = g.get("minContract");
	const salaryCap = g.get("salaryCap");
	const contractDemands = getTeamDemands(players, tid);
	const state = { payroll: await getPayroll(tid) };
	for (const contractDemand of contractDemands) {
		state.payroll += contractDemand.amount;
	}

	while (state.payroll > salaryCap) {
		if (!lowerDemandsOneStep(contractDemands, minContract, state)) {
			return false;
		}
	}
	return true;
};

// With a hard cap, lower the contract demands of players on a team until the team's payroll (signed contracts plus these demands) fits under the cap, like for random players in a new league before their demands become contracts. Only the demands of the players passed in are lowered.
//
// Returns the tids of teams that are still over the cap, because they can't get under it even with all of these players at the min contract.
export const lowerContractDemandsForHardCap = async (
	players: Pick<PlayerWithoutKey, "contractDemand" | "tid">[],
) => {
	const tidsOverCap: number[] = [];
	if (g.get("salaryCapType") !== "hard") {
		return tidsOverCap;
	}

	const teams = await idb.cache.teams.getAll();
	for (const t of teams) {
		if (!t.disabled && !(await lowerTeamDemandsUnderCap(t.tid, players))) {
			tidsOverCap.push(t.tid);
		}
	}

	return tidsOverCap;
};
