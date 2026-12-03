import cancel from "./cancel.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { toUI } from "../../util/toUI.ts";
import type { Phase } from "../../../common/types/phase.ts";
import type {
	Negotiation,
	FlatContractInfo,
} from "../../../common/types/contract.ts";
import type { Player } from "../../../common/types/player.ts";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { actualPhase } from "../../util/actualPhase.ts";
import { getContractDemand } from "../contract/index.ts";
import moodInfo from "../player/moodInfo.ts";
import sign from "../player/sign.ts";
import getPayroll from "../team/getPayroll.ts";

const checkSalaryCap = async (
	negotiation: Negotiation,
	amount: number,
	tid: number,
) => {
	const salaryCapType = g.get("salaryCapType");
	if (salaryCapType === "none") {
		return;
	}

	const payroll = await getPayroll(tid);
	const birdException = negotiation.resigning && salaryCapType === "soft";

	// If this contract brings team over the salary cap, it's not a minimum contract, and it's not re-signing a current
	// player with the Bird exception, ERROR!
	if (
		!birdException &&
		payroll + amount - 1 > g.get("salaryCap") &&
		amount - 1 > g.get("minContract")
	) {
		return `You cannot go over the salary cap to sign ${
			salaryCapType === "hard" ? "players" : "free agents"
		} to contracts higher than the minimum salary.`;
	}
};

// This error is for sanity checking in multi team mode. Need to check for existence of negotiation.tid because it
// wasn't there originally and I didn't write upgrade code. Can safely get rid of it later.
const checkNegotiationOwner = (negotiation: Negotiation, tid: number) => {
	if (negotiation.tid !== undefined && negotiation.tid !== tid) {
		return `This negotiation was started by the ${
			g.get("teamInfoCache")[negotiation.tid]?.region
		} ${g.get("teamInfoCache")[negotiation.tid]?.name} but you are the ${
			g.get("teamInfoCache")[tid]?.region
		} ${
			g.get("teamInfoCache")[tid]?.name
		}. Either switch teams or cancel this negotiation.`;
	}
};

const signPlayer = async (
	p: Player,
	tid: number,
	contract: FlatContractInfo,
	phase: Phase,
) => {
	const rollbackInfo = getRollbackInfo(p);

	const eid = await sign(p, tid, contract, phase);
	await idb.cache.players.put(p);
	await cancel(p.pid);

	return makeRollback(p.pid, tid, phase, eid, rollbackInfo);
};

// Returns an error message if the player can't be signed
const loadWillingPlayer = async (pid: number, tid: number) => {
	const p = await idb.cache.players.get(pid);
	if (!p) {
		return "Invalid pid";
	}

	// Make sure the user didn't do something in another tab to change the willingness to negotiate, such as trading away players
	const mood = await moodInfo(p, tid);
	if (!mood.willing) {
		return "Player is no longer willing to negotiate.";
	}

	return p;
};

const buildContract = (
	p: Player,
	amount: number,
	exp: number,
	phase: Phase,
) => {
	const contract: FlatContractInfo = {
		amount,
		exp,
	};
	if (getContractDemand(p).rookie && phase === PHASE.RESIGN_PLAYERS) {
		// Not sure if the phase condition is necessary. The purpose of this is for hard cap rookies with rookie contract scale.
		contract.rookie = true;
	}
	return contract;
};

const getRollbackInfo = (p: Player) => ({
	numDaysFreeAgent: p.numDaysFreeAgent,
	numPlayersTradedAwayNormalized: helpers.deepCopy(
		p.numPlayersTradedAwayNormalized,
	),
	jerseyNumber: p.jerseyNumber,
	contractDemand: helpers.deepCopy(p.contractDemand),
	contracts: [...p.contracts],
	transactions: helpers.deepCopy(p.transactions),
});

const rollbackSigning = async (
	pid: number,
	tid: number,
	phase: Phase,
	eid: number,
	rollbackInfo: ReturnType<typeof getRollbackInfo>,
) => {
	const p = await idb.cache.players.get(pid);
	if (!p || p.tid !== tid) {
		return false;
	}

	Object.assign(p, rollbackInfo);
	p.tid = PLAYER.FREE_AGENT;

	if (phase === PHASE.RESIGN_PLAYERS) {
		await idb.cache.negotiations.add({
			pid: p.pid,
			tid,
			resigning: true,
		});
	}

	await idb.cache.players.put(p);
	await idb.cache.events.delete(eid);

	void toUI("realtimeUpdate", [["playerMovement"]]);

	return true;
};

const makeRollback =
	(
		pid: number,
		tid: number,
		phase: Phase,
		eid: number,
		rollbackInfo: ReturnType<typeof getRollbackInfo>,
	) =>
	() =>
		rollbackSigning(pid, tid, phase, eid, rollbackInfo);

const validateOffer = async (
	negotiation: Negotiation,
	amount: number,
	tid: number,
) => {
	const capError = await checkSalaryCap(negotiation, amount, tid);
	if (capError) {
		return capError;
	}

	const ownerError = checkNegotiationOwner(negotiation, tid);
	if (ownerError) {
		return ownerError;
	}

	return loadWillingPlayer(negotiation.pid, tid);
};

/**
 * Accept the player's offer.
 *
 * If successful, then the team's current roster will be displayed.
 *
 * @memberOf core.contractNegotiation
 * @param {number} pid An integer that must correspond with the player ID of a player in an ongoing negotiation.
 * @return {Promise.<string=>} If an error occurs, resolves to a string error message.
 */
const accept = async <
	DryRun extends boolean,
	SuccessReturn extends (DryRun extends true ? void : () => Promise<boolean>),
>({
	negotiation,
	amount,
	exp,
	dryRun,
}: {
	negotiation: Negotiation;
	amount: number;
	exp: number;
	dryRun: DryRun;
}) => {
	const tid = g.get("userTid");

	const loaded = await validateOffer(negotiation, amount, tid);
	if (typeof loaded === "string") {
		return loaded;
	}
	const p = loaded;

	const phase = actualPhase();
	const contract = buildContract(p, amount, exp, phase);

	if (!dryRun) {
		return (await signPlayer(p, tid, contract, phase)) as SuccessReturn;
	}

	return undefined as SuccessReturn;
};

export default accept;
