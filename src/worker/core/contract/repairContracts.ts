import { PHASE, PLAYER } from "../../../common/constants.ts";
import {
	getContractExp,
	getCurrentContract,
} from "../../../common/contracts.ts";
import type { Contract } from "../../../common/types/contract.ts";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import g from "../../util/g.ts";
import { getPayrollSeason } from "../../util/getPayrollSeason.ts";
import { isContractFullyPaid, updateOwedByTids } from "./index.ts";

type RepairablePlayer = Pick<
	PlayerWithoutKey,
	"contractDemand" | "contracts" | "owedByTids" | "tid"
>;

const dropContractDemand = (
	p: RepairablePlayer,
	fixes: string[],
	reason: string,
) => {
	delete p.contractDemand;
	fixes.push(reason);
};

const TEAM_PLAYER_DEMAND_FIX =
	"player on a team with a contract had a contract demand";

const fixContractDemand = (
	p: RepairablePlayer,
	contract: Contract | undefined,
	season: number,
	fixes: string[],
) => {
	if (p.tid === PLAYER.RETIRED) {
		if (p.contractDemand) {
			dropContractDemand(p, fixes, "retired player had a contract demand");
		}
	} else if (contract && p.contractDemand && p.tid >= 0) {
		// A player on a team with a contract never has a contract demand (players who haven't re-signed yet are free agents during the re-signing phase)
		dropContractDemand(p, fixes, TEAM_PLAYER_DEMAND_FIX);
	} else if (!contract && !p.contractDemand) {
		// Can be normalized later, see normalizeContractDemands
		p.contractDemand = { amount: g.get("minContract"), exp: season };
		fixes.push("no contract or contract demand");
	}
};

// His last contract, if it can be his current contract
const getCurrentContractCandidate = (p: RepairablePlayer, phase: number) => {
	const canHaveContract =
		p.tid >= 0 || (p.tid === PLAYER.UNDRAFTED && phase === PHASE.FANTASY_DRAFT);
	const lastContract = p.contracts.at(-1);
	const lastContractOpen =
		lastContract !== undefined && !lastContract.endedEarly;

	return canHaveContract &&
		lastContractOpen &&
		getContractExp(lastContract) >= getPayrollSeason()
		? lastContract
		: undefined;
};

// Nobody pays the rest of it, like if it's not known which team released him
const endUnfinishedContract = (
	p: RepairablePlayer,
	endedEarly: NonNullable<Contract["endedEarly"]>,
	fixes: string[],
) => {
	const lastContract = p.contracts.at(-1);
	if (
		lastContract !== undefined &&
		!lastContract.endedEarly &&
		lastContract !== getCurrentContract(p) &&
		!isContractFullyPaid(lastContract)
	) {
		lastContract.endedEarly = endedEarly;
		fixes.push("unfinished contract that is not his current contract");
	}
};

const fixOwedByTids = (p: RepairablePlayer, fixes: string[]) => {
	const prevOwedByTids = JSON.stringify(p.owedByTids);
	updateOwedByTids(p);
	if (JSON.stringify(p.owedByTids) !== prevOwedByTids) {
		fixes.push("owedByTids did not match released contracts");
	}
};

// The rules about contracts that the rest of the game relies on (see getCurrentContract):
//
// - A player who is not retired has either a current contract or a contract demand. Retired players have neither.
// - Only players on a team have a current contract, and it covers the payroll season or later (see getPayrollSeason), so once re-signing starts, an expiring contract is over. In a fantasy draft, players who were on a team keep theirs too (see selectPlayer).
// - Any other contract that still has seasons left to be paid ended early
// - p.owedByTids matches the released contracts that are still owed
//
// The game itself follows these rules, but players from outside the game (league files, imported players) might not. This makes a player follow them, and returns a description of each thing that was fixed.
export const repairContracts = (p: RepairablePlayer) => {
	const phase = g.get("phase");
	const season = g.get("season");
	const fixes: string[] = [];

	fixContractDemand(p, getCurrentContractCandidate(p, phase), season, fixes);
	endUnfinishedContract(p, { season, phase }, fixes);
	fixOwedByTids(p, fixes);

	return fixes;
};
