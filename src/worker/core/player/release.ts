import addToFreeAgents from "./addToFreeAgents.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import logEvent from "../../util/logEvent.ts";
import { PLAYER } from "../../../common/constants.ts";
import {
	cutUnguaranteedSeasons,
	setContractDemandFromCurrentContract,
	updateOwedByTids,
} from "../contract/index.ts";
import { guaranteesSomething } from "../../../common/contractGuarantees.ts";
import type { Contract } from "../../../common/types/contract.ts";
import type { Player } from "../../../common/types/player.ts";
import { getCurrentContract } from "../../../common/contracts.ts";
import { getNumPlayersTradedAwayNormalizedAll } from "./getNumPlayersTradedAwayNormalized.ts";

const isFreeRookieCut = (contract: Contract, justDrafted: boolean) =>
	justDrafted && !guaranteesSomething(contract);

// His contract demand starts from the contract, so it has to be set before the contract is gone
const removeContract = (p: Player, contract: Contract) => {
	setContractDemandFromCurrentContract(p);
	p.contracts = p.contracts.filter((row) => row !== contract);
};

const getRollbackInfo = (p: Player) => ({
	tid: p.tid,
	contracts: helpers.deepCopy(p.contracts),
	contractDemand: helpers.deepCopy(p.contractDemand),
	numDaysFreeAgent: p.numDaysFreeAgent,
	numPlayersTradedAwayNormalized: helpers.deepCopy(
		p.numPlayersTradedAwayNormalized,
	),
	ptModifier: p.ptModifier,
});

// Just drafted players can be released without paying anything, except that a football pick with guaranteed money is owed like any other contract. Otherwise, the team still owes the rest of his contract, except for seasons that are not guaranteed, see addToFreeAgents.
const settleContractOnRelease = (p: Player, justDrafted: boolean) => {
	const contract = getCurrentContract(p);
	let owedByTid: number | undefined = p.tid;
	if (contract && isFreeRookieCut(contract, justDrafted)) {
		removeContract(p, contract);
	} else if (contract && !cutUnguaranteedSeasons(contract)) {
		// No season is owed or was paid, so the contract is removed with nobody owing it
		removeContract(p, contract);
		owedByTid = undefined;
	}
	return owedByTid;
};

const logRelease = (p: Player) =>
	logEvent({
		type: "release",
		text: `The <a href="${helpers.leagueUrl([
			"roster",
			`${g.get("teamInfoCache")[p.tid]?.abbrev}_${p.tid}`,
			g.get("season"),
		])}">${
			g.get("teamInfoCache")[p.tid]?.name
		}</a> released <a href="${helpers.leagueUrl(["player", p.pid])}">${
			p.firstName
		} ${p.lastName}</a>.`,
		showNotification: false,
		pids: [p.pid],
		tids: [p.tid],
	});

type RollbackInfo = ReturnType<typeof getRollbackInfo>;
type ReleaseEventId = Awaited<ReturnType<typeof logRelease>>;

const undoRelease = async (
	pid: number,
	rollbackInfo: RollbackInfo,
	eid: ReleaseEventId,
) => {
	const p = await idb.cache.players.get(pid);

	// Could have been signed by another team since being released
	if (!p || p.tid !== PLAYER.FREE_AGENT) {
		return false;
	}

	Object.assign(p, rollbackInfo);
	updateOwedByTids(p);

	await idb.cache.players.put(p);
	await idb.cache.events.delete(eid);

	return true;
};

/**
 * Release player.
 *
 * This keeps track of what the player's current team owes him, and then calls addToFreeAgents.
 *
 * @memberOf core.player
 * @param {Object} p Player object.
 * @param {boolean} justDrafted True if the player was just drafted by his current team and the regular season hasn't started yet. False otherwise. If True, then the player can be released without paying his salary, except in football when part of his rookie contract is guaranteed.
 * @return {Promise<() => Promise<boolean>>} Resolves to a function that undoes the release, which resolves to true on success and false on failure.
 */
const release = async (p: Player, justDrafted: boolean) => {
	const rollbackInfo = getRollbackInfo(p);
	const owedByTid = settleContractOnRelease(p, justDrafted);

	const eid = await logRelease(p);
	addToFreeAgents(p, await getNumPlayersTradedAwayNormalizedAll(), owedByTid);
	await idb.cache.players.put(p);

	const pid = p.pid;

	// Undo
	return () => undoRelease(pid, rollbackInfo, eid);
};

export default release;
