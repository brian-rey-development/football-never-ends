import { clamp } from "@fne/kernel";
import { PHASE } from "../../../common/constants.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import logEvent from "../../util/logEvent.ts";
import type { Phase } from "../../../common/types/phase.ts";
import type { Player } from "../../../common/types/player.ts";
import type { FlatContractInfo } from "../../../common/types/contract.ts";
import genJerseyNumber from "./genJerseyNumber.ts";
import setJerseyNumber from "./setJerseyNumber.ts";
import { getUserValue, loadUserValueInputs } from "./userValue.ts";
import { addContract, createContract } from "../contract/index.ts";
import { runHook } from "../executive/index.ts";

const getSigningScore = async (p: Player) => {
	await loadUserValueInputs();
	let score = getUserValue(p) - 45;
	score -= 7;
	return Math.round(clamp(score, 0, Infinity));
};

const copyContract = (contractInput: FlatContractInfo) => {
	// Copy so later changes to the contract demand don't affect this
	const contractSummary: FlatContractInfo = {
		amount: contractInput.amount,
		exp: contractInput.exp,
	};
	if (contractInput.rookie) {
		contractSummary.rookie = true;
	}

	// Sigh, don't know why this is needed, but people tell me that sometimes the #1 pick has a massively negative contract
	if (contractSummary.amount < 0) {
		contractSummary.amount = g.get("minContract");
	}

	return contractSummary;
};

const startNewTeam = async (
	p: Player,
	tid: number,
	isRookie: boolean,
	phase: Phase,
) => {
	p.tid = tid;
	p.numDaysFreeAgent = 0;
	p.gamesUntilTradable = isRookie ? 0 : Math.round(0.17 * g.get("numGames")); // 14 for basketball, 3 for football
	delete p.numPlayersTradedAwayNormalized;

	// Handle stats if the season is in progress. Otherwise, not needed until next season.
	if (phase <= PHASE.PLAYOFFS) {
		// Cache indexes only see a new team once the player is put back, and the jersey number lookup reads the team's roster from an index
		await idb.cache.players.put(p);
		setJerseyNumber(p, await genJerseyNumber(p));
	}
};

const getContractType = (
	contractSummary: FlatContractInfo,
	resigning: boolean,
) => {
	if (contractSummary.rookie) {
		return "rookie";
	}
	return resigning ? "reSign" : "freeAgent";
};

type Signing = {
	p: Player;
	tid: number;
	contract: FlatContractInfo;
	eid: number;
	score: number;
	phase: Phase;
};

const recordFreeAgentSigning = async (signing: Signing) => {
	const { p, eid } = signing;
	p.transactions ??= [];
	p.transactions.push({
		season: g.get("season"),
		phase: g.get("phase"),
		tid: p.tid,
		type: "freeAgent",
		eid,
	});
	await runHook("onSigning", signing);
};

const isRookieSigning = (p: Player, tid: number) =>
	p.stats.length === 0 &&
	p.draft.year === g.get("season") &&
	p.draft.tid === tid;

const isResigning = (p: Player, phase: Phase) =>
	phase === PHASE.RESIGN_PLAYERS && p.draft.year !== g.get("season");

const logSigningEvent = (
	p: Player,
	contract: FlatContractInfo,
	score: number,
	resigning: boolean,
) =>
	logEvent({
		type: resigning ? "reSigned" : "freeAgent",
		showNotification: false,
		pids: [p.pid],
		tids: [p.tid],
		score,
		contract,
		phase: g.get("phase"),
	});

const addSignedContract = (
	p: Player,
	contract: FlatContractInfo,
	eid: number,
	resigning: boolean,
) =>
	addContract(
		p,
		createContract({
			contract,
			eid,
			draftRound: p.draft.round,
			type: getContractType(contract, resigning),
		}),
	);

const sign = async (
	p: Player,
	tid: number,
	contractInput: FlatContractInfo,
	phase: Phase,
) => {
	local.undoLog.invalidate("transaction");
	const isRookie = isRookieSigning(p, tid);
	await startNewTeam(p, tid, isRookie, phase);
	const score = await getSigningScore(p);
	const contract = copyContract(contractInput);
	const resigning = isResigning(p, phase);
	const eid = await logSigningEvent(p, contract, score, resigning);
	addSignedContract(p, contract, eid, resigning);

	if (!resigning && !isRookie) {
		await recordFreeAgentSigning({ p, tid, contract, eid, score, phase });
	}
	return eid;
};

export default sign;
