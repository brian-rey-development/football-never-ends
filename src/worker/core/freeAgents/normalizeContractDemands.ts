import { clamp } from "@fne/kernel";
import { idb } from "../../db/idb.ts";
import { PLAYER, PHASE } from "../../../common/constants.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import { getContractStartSeason } from "../../util/getContractStartSeason.ts";
import type { Player } from "../../../common/types/player.ts";
import type { Team } from "../../../common/types/team.ts";
import { countBy, orderBy } from "../../../common/utils.ts";
import { randInt, shuffle, uniform } from "../../../common/random.ts";
import { getCumulativeWeights } from "./getCumulativeWeights.ts";
import {
	getConsensusEstimate,
	getConsensusValue,
} from "../player/teamPerception.ts";
import { getInSeasonContractExp } from "./decreaseDemands.ts";
import { getContractSummaryOrThrow } from "../contract/index.ts";
import getRookieContractLength from "../draft/getRookieContractLength.ts";
import getRookieSalaries from "../draft/getRookieSalaries.ts";
import { getRookieSalary } from "../draft/getRookieSalary.ts";
import genContract from "../player/genContract.ts";
import getContracts from "../team/getContracts.ts";
import getPayroll from "../team/getPayroll.ts";

const TEMP = 0.35;
const LEARNING_RATE = 0.5;

// Higher means more unequal salaries
const PARAM = 1;

const NUM_BIDS_BEFORE_REMOVED = 2;

const getExpiration = (
	p: Player,
	randomizeExp: boolean,
	contractStartSeason: number,
) => {
	// Contract length is set by the market, so it follows the public estimate of ovr and not the truth
	const { ovr, pot } = getConsensusEstimate(p);

	// pot is predictable via age+ovr with R^2=0.94, so skip it b/c wasn't in data
	const age = g.get("season") - p.born.year;
	let years =
		1 +
		0.001629 * (age * age) -
		0.003661 * (age * ovr) +
		0.002178 * (ovr * ovr) +
		0 * pot;
	years = Math.round(years);

	// Randomize expiration for contracts generated at beginning of new game
	if (randomizeExp) {
		years = randInt(1, years);
		years = clamp(years, 1, g.get("maxContractLength"));
	} else {
		years = clamp(
			years,
			g.get("minContractLength"),
			g.get("maxContractLength"),
		);
	}

	return contractStartSeason + years - 1;
};

type NormalizeType =
	| "newLeague"
	| "freeAgentsOnly"
	| "includeExpiringContracts"
	| "dummyExpiringContracts";

type PlayerInfo = {
	pid: number;
	dummy: boolean;
	value: number;
	softmaxValue: number;
	numBids: number;
	contractAmount: number;
	p: Player;
};

type RookieSalaries = ReturnType<typeof getRookieSalaries>;

type TeamWithPayroll = Team & { payroll: number };

type ContractBounds = {
	minContract: number;
	maxContract: number;
	salaryCap: number;
};

type NormalizeOptions = {
	type: NormalizeType;
	pids?: number[];
	nextSeason?: boolean;
};

const getContractBounds = (): ContractBounds => ({
	maxContract: g.get("maxContract"),
	minContract: g.get("minContract"),
	salaryCap: g.get("salaryCap"),
});

const selectPlayers = (
	type: NormalizeType,
	playersAll: Player[],
	season: number,
) => {
	if (type === "newLeague") {
		return playersAll;
	}
	if (type === "freeAgentsOnly") {
		return playersAll.filter((p) => p.tid === PLAYER.FREE_AGENT);
	}
	return playersAll.filter(
		(p) =>
			p.tid === PLAYER.FREE_AGENT || getContractSummaryOrThrow(p).exp <= season,
	);
};

// Store contracts here, so they can be edited without editing player object (for including dummy players in pool)
const buildPlayerInfos = (
	players: Player[],
	type: NormalizeType,
	pidsSet: Set<number> | undefined,
	minContract: number,
	maxContract: number,
): PlayerInfo[] =>
	players.map((p) => {
		let dummy = false;
		if (pidsSet) {
			dummy = !pidsSet.has(p.pid);
		} else if (
			type === "dummyExpiringContracts" &&
			p.tid !== PLAYER.FREE_AGENT
		) {
			dummy = true;
		}

		const consensusValue = getConsensusValue(p);
		const value = (consensusValue < 0 ? -1 : 1) * consensusValue ** 2;

		return {
			pid: p.pid,
			dummy,
			value,
			softmaxValue: value * TEMP,
			numBids: 0,
			contractAmount: clamp(
				getContractSummaryOrThrow(p).amount,
				minContract,
				maxContract,
			),
			p,
		};
	});

const getBiddingPool = (type: NormalizeType, playerInfos: PlayerInfo[]) => {
	if (type !== "newLeague") {
		return playerInfos;
	}
	// For performance, just assume the bottom X% of the league will be min contracts
	const cutoff = Math.round(0.75 * playerInfos.length);
	const ordered = orderBy(playerInfos, "value", "desc");
	return ordered.slice(0, cutoff);
};

const loadTeamPayrolls = async (
	type: NormalizeType,
	pidsSet: Set<number> | undefined,
	season: number,
) => {
	const teams: TeamWithPayroll[] = (await idb.cache.teams.getAll())
		.filter((t) => !t.disabled)
		.map((t) => ({
			...t,
			payroll: 0,
		}));
	for (const t of teams) {
		const contracts = (await getContracts(t.tid)).filter((contract) => {
			if (pidsSet?.has(contract.pid)) {
				return false;
			}

			if (type === "newLeague" || type === "freeAgentsOnly") {
				return true;
			}

			return contract.exp > season;
		});
		t.payroll = await getPayroll(contracts);
	}
	return teams;
};

const getStartingCapSpace = (
	type: NormalizeType,
	payroll: number,
	salaryCap: number,
) => {
	let capSpace = salaryCap - payroll;
	if (type === "newLeague") {
		if (g.get("salaryCapType") !== "hard") {
			// Simulating that teams could have gone over the cap to sign players with bird rights
			capSpace += salaryCap;
		} else {
			// Not sure why lol
			capSpace += 0.5 * salaryCap;
		}
	}
	return capSpace;
};

const placeTeamBids = (
	pool: PlayerInfo[],
	startingCapSpace: number,
	minContract: number,
) => {
	let capSpace = startingCapSpace;
	// Lower number results in higher bids (more players being selected, and therefore having increases) but seems to be too much in hypothetical FAs (everything except freeAgentsOnly) because we don't know that all these players are actually going to be available
	const availablePlayers = pool.filter(
		(p) => p.contractAmount <= capSpace && p.numBids < NUM_BIDS_BEFORE_REMOVED,
	);
	while (capSpace > minContract && availablePlayers.length > 0) {
		const weights = getCumulativeWeights(availablePlayers, PARAM);
		const draw = Math.random() * weights.at(-1)!;
		const p = availablePlayers[weights.findIndex((weight) => weight >= draw)]!;

		p.numBids += 1;
		capSpace -= p.contractAmount;
		if (capSpace > minContract) {
			// Preserve the order used by weighted choice while removing unavailable players.
			let count = 0;
			for (const candidate of availablePlayers) {
				if (candidate !== p && !(candidate.contractAmount > capSpace)) {
					availablePlayers[count++] = candidate;
				}
			}
			availablePlayers.length = count;
		}
	}
};

const adjustDemandsAfterRound = (
	pool: PlayerInfo[],
	offset: number,
	{ minContract, maxContract }: ContractBounds,
	updatedPIDs: Set<number>,
) => {
	const scaleUp = 1.0 + offset;
	const scaleDown = 1.0 - offset;
	for (const p of pool) {
		const playerBids = p.numBids;
		if (playerBids === 0) {
			// Got 0 bids - decrease demands
			if (p.contractAmount >= minContract) {
				p.contractAmount = clamp(
					p.contractAmount * scaleDown,
					minContract,
					maxContract,
				);
				updatedPIDs.add(p.pid);
			}
		} else if (playerBids > 1) {
			// Got multiple bids - increase demands
			if (p.contractAmount <= maxContract) {
				p.contractAmount = clamp(
					p.contractAmount * scaleUp,
					minContract,
					maxContract,
				);
				updatedPIDs.add(p.pid);
			}
		}
	}
};

const runBiddingRounds = (
	type: NormalizeType,
	numRounds: number,
	playerInfos: PlayerInfo[],
	teams: TeamWithPayroll[],
	bounds: ContractBounds,
) => {
	const pool = getBiddingPool(type, playerInfos);
	const updatedPIDs = new Set<number>();
	const randTeams = [...teams];
	for (let i = 0; i < numRounds; i++) {
		const offset = LEARNING_RATE * (1 / (1 + i / numRounds) ** 4);

		for (const p of pool) {
			p.numBids = 0;
		}
		shuffle(randTeams);
		for (const t of randTeams) {
			const capSpace = getStartingCapSpace(type, t.payroll, bounds.salaryCap);
			placeTeamBids(pool, capSpace, bounds.minContract);
		}

		adjustDemandsAfterRound(pool, offset, bounds, updatedPIDs);
	}
	return updatedPIDs;
};

// For includeExpiringContracts, every player needs a new contract demand, even if his amount didn't change, because his exp is from his expiring contract
const needsNewDemand = (
	info: PlayerInfo,
	type: NormalizeType,
	numRounds: number,
	updatedPIDs: Set<number>,
) =>
	(type === "freeAgentsOnly" ||
		type === "newLeague" ||
		type === "includeExpiringContracts" ||
		numRounds === 0 ||
		updatedPIDs.has(info.pid)) &&
	!info.dummy;

// Set contract amounts to final values, especially for numRounds=0
const setFinalAmounts = (
	infos: PlayerInfo[],
	type: NormalizeType,
	numRounds: number,
	rookieSalaries: RookieSalaries | undefined,
	season: number,
) => {
	for (const info of infos) {
		const p = info.p;
		if (rookieSalaries && p.draft.year === season) {
			info.contractAmount = getRookieSalary(p.draft, rookieSalaries);
		} else if (numRounds === 0) {
			info.contractAmount = genContract(p, type === "newLeague").amount;
		} else if (type === "newLeague") {
			info.contractAmount *= uniform(0.4, 1.1);
		}
	}
};

const countOpenRosterSpots = (
	teams: TeamWithPayroll[],
	playersAll: Player[],
) => {
	let numOpenRosterSpots = 0;
	const numPlayersByTid = countBy(playersAll, (p) => p.tid);
	for (const t of teams) {
		const numPlayers = numPlayersByTid[t.tid] ?? 0;
		numOpenRosterSpots += Math.max(0, g.get("maxRosterSize") - numPlayers);
	}
	return numOpenRosterSpots;
};

const fitDemandsToCapSpace = (
	infos: PlayerInfo[],
	teams: TeamWithPayroll[],
	playersAll: Player[],
	{ minContract, maxContract, salaryCap }: ContractBounds,
) => {
	if (maxContract === minContract) {
		return;
	}

	let totalCapSpace = 0;
	for (const t of teams) {
		totalCapSpace += clamp(salaryCap - t.payroll, 0, Infinity);
	}

	if (totalCapSpace === 0) {
		// No cap space, min contracts for everyone
		for (const info of infos) {
			info.contractAmount = minContract;
		}
		return;
	}

	const sorted = orderBy(infos, "value", "desc");
	const numOpenRosterSpots = countOpenRosterSpots(teams, playersAll);

	// For the top free agents (up to the available number of roster spots), adjust their contract demands up/down based on available cap space. Anyone beyond the available number of roster spots, set to a min contract
	let topPlayersAmountSum = 0;
	let topPlayersCount = 0; // In case there are fewer than roster spots, somehow
	for (const [i, info] of sorted.entries()) {
		const playerNum = i + 1;

		if (playerNum < numOpenRosterSpots) {
			topPlayersAmountSum += info.contractAmount;
			topPlayersCount += 1;
		} else {
			info.contractAmount = minContract;
		}
	}

	// Adjust contracts of top players - bound is so it's not too crazy, especially in a new league
	const fraction = clamp(totalCapSpace / topPlayersAmountSum, 0.6, 1.4);
	for (const info of sorted.slice(0, topPlayersCount)) {
		info.contractAmount =
			minContract +
			(info.contractAmount - minContract) * fraction * uniform(0.75, 1);
	}
};

// HACK - assume within first 3 years it is a rookie contract. Only need to check players with draftPickAutoContract disabled, because otherwise there is other code handling rookie contracts.
const applyLegacyRookieLabel = (
	p: Player,
	type: NormalizeType,
	amount: number,
	labelAsRookieContract: boolean | undefined,
) => {
	if (
		type === "newLeague" &&
		p.draft.round > 0 &&
		!g.get("draftPickAutoContract")
	) {
		if (g.get("season") <= p.draft.year + 3) {
			// Decrease salary by 50%, like in newPhaseResignPlayers
			return { amount: amount / 2, labelAsRookieContract: true };
		}
	}
	return { amount, labelAsRookieContract };
};

type ExpirationContext = {
	type: NormalizeType;
	rookieSalaries: RookieSalaries | undefined;
	season: number;
	contractStartSeason: number;
	minNewContractExp: number;
	bounds: ContractBounds;
};

const writeContractDemand = (info: PlayerInfo, ctx: ExpirationContext) => {
	const { type, rookieSalaries, season, contractStartSeason } = ctx;
	const { minContract, maxContract } = ctx.bounds;
	const p = info.p;

	let exp =
		rookieSalaries && p.draft.year === season
			? g.get("season") + getRookieContractLength(p.draft.round)
			: getExpiration(p, type === "newLeague", contractStartSeason);

	// During regular season, should only look for short contracts that teams will actually sign
	const inSeasonShortContract =
		type === "dummyExpiringContracts" && info.contractAmount >= maxContract / 4;
	if (inSeasonShortContract) {
		info.contractAmount = (info.contractAmount + maxContract / 4) / 2;
	}

	const labeled = applyLegacyRookieLabel(
		p,
		type,
		info.contractAmount,
		rookieSalaries && p.draft.year === season,
	);
	const amount = clamp(
		helpers.roundContract(labeled.amount),
		minContract,
		maxContract,
	);

	if (inSeasonShortContract) {
		exp = getInSeasonContractExp(amount, contractStartSeason);
	}

	// Make sure to remove "temp" flag!
	p.contractDemand = {
		amount,
		exp,
	};
	if (
		p.tid === PLAYER.FREE_AGENT &&
		p.contractDemand.exp < ctx.minNewContractExp
	) {
		p.contractDemand.exp = ctx.minNewContractExp;
	}

	if (labeled.labelAsRookieContract) {
		p.contractDemand.rookie = true;
	}
};

const loadCandidates = async (
	type: NormalizeType,
	pidsSet: Set<number> | undefined,
	{ minContract, maxContract }: ContractBounds,
	season: number,
) => {
	const playersAll = await idb.cache.players.indexGetAll("playersByTid", [
		PLAYER.FREE_AGENT,
		Infinity,
	]);
	const players = selectPlayers(type, playersAll, season);
	const playerInfos = buildPlayerInfos(
		players,
		type,
		pidsSet,
		minContract,
		maxContract,
	);
	const teams = await loadTeamPayrolls(type, pidsSet, season);
	return { playersAll, playerInfos, teams };
};

// nextSeason is for newPhasePreseason, where season has already been incremented but phase has not been updated yet
const buildExpirationContext = (
	type: NormalizeType,
	nextSeason: boolean | undefined,
	rookieSalaries: ExpirationContext["rookieSalaries"],
	season: number,
	bounds: ContractBounds,
): ExpirationContext => {
	const contractStartSeason = getContractStartSeason(
		nextSeason ? PHASE.PRESEASON : undefined,
	);
	return {
		type,
		rookieSalaries,
		season,
		contractStartSeason,
		minNewContractExp: contractStartSeason + g.get("minContractLength") - 1,
		bounds,
	};
};

const writeContractDemands = (infos: PlayerInfo[], ctx: ExpirationContext) => {
	for (const info of infos) {
		writeContractDemand(info, ctx);
	}
};

// See selectPlayer.ts - for hard cap, players are not auto signed, so special logic here
const getHardCapRookieSalaries = () => {
	if (g.get("draftPickAutoContract") && g.get("salaryCapType") === "hard") {
		return getRookieSalaries();
	}
};

// "includeExpiringContracts" - use this at the start of re-signing phase
// "freeAgentsOnly" - use this at the start of free agency phase
// "dummyExpiringContracts" - use this at beginning of regular season, or during season (like when releasing a player)
export const normalizeContractDemands = async ({
	type,
	pids,
	nextSeason,
}: NormalizeOptions) => {
	if (pids && pids.length === 0) {
		return;
	}

	const pidsSet = pids ? new Set(pids) : undefined;

	const bounds = getContractBounds();
	const season = g.get("season");

	// No bidding rounds, because the auction had too much variance. The demands come from the genContract formula instead
	const numRounds = 0;

	const { playersAll, playerInfos, teams } = await loadCandidates(
		type,
		pidsSet,
		bounds,
		season,
	);
	const updatedPIDs = runBiddingRounds(
		type,
		numRounds,
		playerInfos,
		teams,
		bounds,
	);

	const rookieSalaries = getHardCapRookieSalaries();
	const playerInfosToUpdate = playerInfos.filter((info) =>
		needsNewDemand(info, type, numRounds, updatedPIDs),
	);

	setFinalAmounts(playerInfosToUpdate, type, numRounds, rookieSalaries, season);
	if (numRounds === 0 && type === "freeAgentsOnly") {
		fitDemandsToCapSpace(playerInfosToUpdate, teams, playersAll, bounds);
	}

	writeContractDemands(
		playerInfosToUpdate,
		buildExpirationContext(type, nextSeason, rookieSalaries, season, bounds),
	);

	await idb.cache.players.putAll(playerInfosToUpdate.map((info) => info.p));
};
