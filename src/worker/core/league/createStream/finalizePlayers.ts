import { PHASE } from "../../../../common/constants.ts";
import { getCurrentContract } from "../../../../common/contracts.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import type { Player } from "../../../../common/types/player.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { addContract, createContract } from "../../contract/index.ts";
import { TOO_MANY_TEAMS_TOO_SLOW } from "../../season/newScheduleGood.ts";
import type { NewLeaguePlayer } from "./types.ts";
import { lowerContractDemandsForHardCap } from "../../freeAgents/lowerContractDemandsForHardCap.ts";
import { normalizeContractDemands } from "../../freeAgents/normalizeContractDemands.ts";
import addRelatives from "../../player/addRelatives.ts";
import genJerseyNumber from "../../player/genJerseyNumber.ts";
import setJerseyNumber from "../../player/setJerseyNumber.ts";
import updateValues from "../../player/updateValues.ts";

const HARD_CAP_ERROR =
	"Invalid combination of salaryCapType, salaryCap, and minContract - a team full of min contract players is still over the hard cap";

const signContractDemand = (p: NewLeaguePlayer, phase: Phase) => {
	const { contractDemand } = p;
	if (!contractDemand) {
		return;
	}

	const season = g.get("season");
	const unsignedDraftPick =
		p.draft.year === season &&
		phase >= PHASE.DRAFT &&
		contractDemand.exp <= season;
	if (!unsignedDraftPick) {
		const contract = createContract({
			contract: contractDemand,
			type: contractDemand.rookie ? "rookie" : "unknown",
			draftRound: p.draft.round,
		});
		addContract(p, contract);
	}
};

const clearTemporaryFlags = (p: NewLeaguePlayer) => {
	const rookieContract = !!p.rookieContract;
	delete p.rookieContract;

	if (p.contractDemand) {
		delete p.contractDemand.temp;
		if (rookieContract) {
			p.contractDemand.rookie = true;
		}
	}
	return rookieContract;
};

// Players on a team who don't have a contract yet, like random players, sign their contract demand. Except unsigned draft picks, who will sign during the re-signing phase.
const finalizeContract = (p: NewLeaguePlayer, phase: Phase) => {
	const rookieContract = clearTemporaryFlags(p);
	if (p.tid < 0) {
		return;
	}

	const currentContract = getCurrentContract(p);
	if (!currentContract) {
		signContractDemand(p, phase);
	} else if (rookieContract && currentContract.type === "unknown") {
		currentContract.type = "rookie";
	}
};

// Fix jersey numbers, which matters for league files where that data might be invalid (conflicts) or incomplete. Important to do this here at the end, so incomplete jersey numbers can be filled in with full knowledge of any teammate jersey numbers, otherwise you might randomly pick one on import and have that unknowingly conflict with a manually specified one
const fixJerseyNumber = async (p: Player, phase: Phase) => {
	if (p.tid >= 0 && p.jerseyNumber === undefined && phase <= PHASE.PLAYOFFS) {
		setJerseyNumber(p, await genJerseyNumber(p));
	}
};

const refreshPlayers = async (fileHasPlayers: boolean, phase: Phase) => {
	// If no players were uploaded in custom league file, add some relatives!
	if (!fileHasPlayers && g.get("numTeams") < TOO_MANY_TEAMS_TOO_SLOW) {
		for (const p of await idb.cache.players.getAll()) {
			await addRelatives(p);
		}
	}

	// A new loop, because addRelatives updates the database
	const players = await idb.cache.players.getAll();
	for (const p of players) {
		if (fileHasPlayers) {
			await fixJerseyNumber(p, phase);
		}
		await updateValues(p);
	}
	return players;
};

// Adjustment for hard cap - lower contracts of random players for teams above cap. Their contract demands become their contracts below.
const lowerContractsForHardCap = async (players: Player[]) => {
	const tidsOverCap = await lowerContractDemandsForHardCap(players);
	if (tidsOverCap.length > 0) {
		throw new Error(HARD_CAP_ERROR);
	}
};

// Contract demands that will be normalized become contracts after that
const signNonTemporaryPlayers = async (players: Player[], phase: Phase) => {
	for (const p of players) {
		if (!p.contractDemand?.temp) {
			finalizeContract(p, phase);
		}
	}

	// players are the objects stored in the cache, so mutations above are already visible to cache reads. This just marks them as dirty
	await idb.cache.players.putAll(players);
};

const normalizeTemporaryDemands = (players: Player[]) =>
	normalizeContractDemands({
		type: "newLeague",
		pids: players.filter((p) => p.contractDemand?.temp).map((p) => p.pid),
	});

// Not refreshed, because the addRelatives call above might make a copy of a player object and write it to the cache, in which case the prior objects for those players will be stale.
const signEveryone = async (fileHasPlayers: boolean, phase: Phase) => {
	const players = await idb.cache.players.getAll();
	if (!fileHasPlayers) {
		await lowerContractsForHardCap(players);
	}
	for (const p of players) {
		finalizeContract(p, phase);
	}

	// Maybe not needed, but let's be sure
	await idb.cache.players.putAll(players);
};

type FinalizeProps = {
	fileHasPlayers: boolean;
	phase: Phase;
};

/** Gives the players of a new league their contracts, relatives, values and jersey numbers, once all of them are in the cache. */
export const finalizeActivePlayers = async (props: FinalizeProps) => {
	const { fileHasPlayers, phase } = props;
	const refreshed = await refreshPlayers(fileHasPlayers, phase);
	await signNonTemporaryPlayers(refreshed, phase);
	await normalizeTemporaryDemands(refreshed);

	await signEveryone(fileHasPlayers, phase);
};
