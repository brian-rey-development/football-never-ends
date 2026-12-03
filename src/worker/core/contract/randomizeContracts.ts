import { getCurrentContract } from "../../../common/contracts.ts";
import type {
	Contract,
	FlatContractInfo,
} from "../../../common/types/contract.ts";
import type { Player } from "../../../common/types/player.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { getContractStartSeason } from "../../util/getContractStartSeason.ts";
import {
	addContract,
	createContract,
	endContract,
	getContractDemand,
	getRemainingContractSeasons,
	truncateContractBefore,
} from "./index.ts";
import getRookieContractLength from "../draft/getRookieContractLength.ts";
import getRookieSalaries from "../draft/getRookieSalaries.ts";
import { getRookieSalary } from "../draft/getRookieSalary.ts";
import { lowerContractDemandsForHardCap } from "../freeAgents/lowerContractDemandsForHardCap.ts";
import { normalizeContractDemands } from "../freeAgents/normalizeContractDemands.ts";

// Cut a contract that is being replaced by a new one starting at startSeason. If startSeason was already partly paid (during the season), the contract keeps that season and ended early, since the new contract covers that season too. If none of the contract is left, it was never paid, so it's removed.
const replaceContractFrom = (
	p: Pick<Player, "contracts">,
	contract: Contract,
	startSeason: number,
) => {
	const paidStartSeason = contract.payments.some(
		(payment) => payment.season === startSeason,
	);
	const keepBefore = paidStartSeason ? startSeason + 1 : startSeason;

	if (truncateContractBefore(contract, keepBefore)) {
		// Only does anything if startSeason is kept, otherwise the rest of the contract was already paid
		endContract(contract, {
			season: g.get("season"),
			phase: g.get("phase"),
		});
	} else {
		p.contracts = p.contracts.filter((row) => row !== contract);
	}
};

// Whether the rest of a contract, from the start of a new contract on, is the same as the new contract
const isSameRemainingContract = (contract: Contract, newContract: Contract) => {
	if (contract.type !== newContract.type) {
		return false;
	}

	const remaining = getRemainingContractSeasons(contract, newContract.start);
	return (
		remaining.start === newContract.start &&
		remaining.amounts.length === newContract.amounts.length &&
		remaining.amounts.every((amount, i) => amount === newContract.amounts[i])
	);
};

// Like in a new league (see createRandomPlayers), with rookie scale contracts, a drafted player whose rookie scale contract would still be running gets one for his draft slot, rather than a contract based on his value. undefined if he doesn't get one.
const getRookieScaleContract = (
	p: Pick<Player, "draft">,
	rookieSalaries: number[],
	startSeason: number,
): FlatContractInfo | undefined => {
	if (!g.get("draftPickAutoContract") || p.draft.round <= 0) {
		return;
	}

	const exp = p.draft.year + getRookieContractLength(p.draft.round);
	if (exp < startSeason) {
		return;
	}

	return {
		amount: getRookieSalary(p.draft, rookieSalaries),
		exp,
		rookie: true,
	};
};

// Contract demand that normalizeContractDemands starts from, the same as for random players in a new league (see createRandomPlayers): his rookie salary if he was drafted, otherwise the min contract. Not his current contract, because normalizeContractDemands mostly adjusts the amount it starts from, so expensive contracts would tend to stay expensive.
const getInitialContractDemand = (
	p: Pick<Player, "draft">,
	rookieSalaries: number[],
	startSeason: number,
): FlatContractInfo => {
	return {
		amount:
			p.draft.round > 0
				? getRookieSalary(p.draft, rookieSalaries)
				: g.get("minContract"),
		exp: startSeason,
	};
};

type RandomizeResult = "unchanged" | "replaced" | "needsNormalizing";

// Like random players in a new league, he gets a contract demand, which is normalized later and then becomes his contract
const resetToContractDemand = (
	p: Player,
	contract: Contract,
	rookieSalaries: number[],
	startSeason: number,
): RandomizeResult => {
	replaceContractFrom(p, contract, startSeason);
	p.contractDemand = getInitialContractDemand(p, rookieSalaries, startSeason);
	return "needsNormalizing";
};

// Already on the same rookie contract he would have in a new league. Replacing it with the same thing would just clutter his contract history. But if it's different, like if the rookie scale changed since he was drafted, it's replaced.
const replaceWithRookieScale = (
	p: Player,
	contract: Contract,
	rookieScaleContract: FlatContractInfo,
	startSeason: number,
): RandomizeResult => {
	const newContract = createContract({
		contract: rookieScaleContract,
		type: "rookie",
		draftRound: p.draft.round,
	});
	if (isSameRemainingContract(contract, newContract)) {
		return "unchanged";
	}

	replaceContractFrom(p, contract, startSeason);
	addContract(p, newContract);
	return "replaced";
};

// Players who haven't signed yet, like some draft picks, don't have a contract to randomize
const randomizePlayerContract = (
	p: Player,
	rookieSalaries: number[],
	startSeason: number,
): RandomizeResult => {
	const contract = getCurrentContract(p);
	if (!contract) {
		return "unchanged";
	}

	const rookieScaleContract = getRookieScaleContract(
		p,
		rookieSalaries,
		startSeason,
	);
	if (!rookieScaleContract) {
		return resetToContractDemand(p, contract, rookieSalaries, startSeason);
	}
	return replaceWithRookieScale(p, contract, rookieScaleContract, startSeason);
};

const addDemandContracts = (players: Player[]) => {
	for (const p of players) {
		const contractDemand = getContractDemand(p);
		addContract(
			p,
			createContract({
				contract: contractDemand,
				type: contractDemand.rookie ? "rookie" : "unknown",
				draftRound: p.draft.round,
			}),
		);
	}
};

const randomizeTeamContracts = async (startSeason: number) => {
	const rookieSalaries = getRookieSalaries();
	const playersChanged: Player[] = [];
	const pidsToNormalize: number[] = [];
	for (const p of await idb.cache.players.indexGetAll("playersByTid", [
		0,
		Infinity,
	])) {
		const result = randomizePlayerContract(p, rookieSalaries, startSeason);
		if (result === "unchanged") {
			continue;
		}
		if (result === "needsNormalizing") {
			pidsToNormalize.push(p.pid);
		}
		playersChanged.push(p);
	}
	await idb.cache.players.putAll(playersChanged);
	return pidsToNormalize;
};

// Re-fetch players, because normalizeContractDemands might have changed some objects
const getPlayersToNormalize = async (pidsToNormalize: number[]) => {
	const pids = new Set(pidsToNormalize);
	const players = await idb.cache.players.indexGetAll("playersByTid", [
		0,
		Infinity,
	]);
	return players.filter((p) => pids.has(p.pid));
};

// Give every player on a team a new contract, like random players in a new league: a rookie scale contract for recent draft picks (see getRookieScaleContract), otherwise a contract based on his value (see normalizeContractDemands). The new contracts start at the first season that isn't fully paid yet, and the old contracts stay in contract history up to then.
export const randomizeContracts = async () => {
	const pidsToNormalize = await randomizeTeamContracts(
		getContractStartSeason(),
	);

	await normalizeContractDemands({
		type: "newLeague",
		pids: pidsToNormalize,
	});
	const playersNormalized = await getPlayersToNormalize(pidsToNormalize);

	// A team can still be over the hard cap if its rookie contracts and released players are too much, but there's nothing more that can be done about that here
	await lowerContractDemandsForHardCap(playersNormalized);

	addDemandContracts(playersNormalized);
	await idb.cache.players.putAll(playersNormalized);
};
