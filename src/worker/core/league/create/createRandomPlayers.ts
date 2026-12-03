import { PHASE } from "../../../../common/constants.ts";
import { POSITION_COUNTS, positionCount } from "@fne/football";
import { groupByUnique, orderBy } from "../../../../common/utils.ts";
import type { PlayerWithoutKey } from "../../../../common/types/player.ts";
import type { FlatContractInfo } from "../../../../common/types/contract.ts";
import type { Team } from "../../../../common/types/team.ts";
import g from "../../../util/g.ts";
import { shuffle } from "../../../../common/random.ts";
import genPlayersWithoutSaving from "../../draft/genPlayersWithoutSaving.ts";
import getRookieContractLength from "../../draft/getRookieContractLength.ts";
import getRookieSalaries from "../../draft/getRookieSalaries.ts";
import { getRookieSalary } from "../../draft/getRookieSalary.ts";
import getBest from "../../freeAgents/getBest.ts";
import playerAddToFreeAgents from "../../player/addToFreeAgents.ts";
import develop from "../../player/develop.ts";
import genJerseyNumber from "../../player/genJerseyNumber.ts";
import setContractDemand from "../../player/setContractDemand.ts";
import setJerseyNumber from "../../player/setJerseyNumber.ts";
import value from "../../player/value.ts";

const getNumPlayersPerTeam = () => {
	return Math.max(g.get("maxRosterSize") - 2, g.get("minRosterSize"));
};

type TeamsByTid = Record<number, TeamInfo | undefined>;

type RosterContext = {
	players: PlayerWithoutKey[];
	teamsByTid: TeamsByTid;
	numPlayersByTid: Record<number, number>;
	teamJerseyNumbers: Record<number, string[]>;
};

const DEFAULT_PAST_SEASONS = 20;
const DEFAULT_RETIRE_AGE = 35;
const MEAN_OVR_FOR_VALUE = 47;
const STD_OVR_FOR_VALUE = 10;

const getForceRetireDiff = (averageDraftAge: number) => {
	const forceRetireSeasons = g.get("forceRetireSeasons");
	const forceRetireAgeDiff = g.get("forceRetireAge") - averageDraftAge;
	return forceRetireSeasons > 0 && forceRetireAgeDiff > 0
		? Math.min(forceRetireSeasons, forceRetireAgeDiff)
		: Math.max(forceRetireSeasons, forceRetireAgeDiff);
};

// Generate past 20 years of draft classes, unless forceRetireSeasons/forceRetireAge/draftAges make that infeasible
const getSeasonsSimmed = () => {
	const draftAges = g.get("draftAges");
	const averageDraftAge = Math.round((draftAges[0] + draftAges[1]) / 2);
	const forceRetireDiff = getForceRetireDiff(averageDraftAge);
	if (forceRetireDiff > 0 && forceRetireDiff < DEFAULT_PAST_SEASONS) {
		return forceRetireDiff;
	}

	// Maybe add some extra seasons, for leagues when players start young
	const estimatedRetireAge =
		forceRetireDiff > 0 ? g.get("forceRetireAge") : DEFAULT_RETIRE_AGE;
	return Math.max(DEFAULT_PAST_SEASONS, estimatedRetireAge - averageDraftAge);
};

const setValueForOrdering = (p: PlayerWithoutKey) => {
	p.value = value(p, {
		ovrMean: MEAN_OVR_FOR_VALUE,
		ovrStd: STD_OVR_FOR_VALUE,
	});
};

const getRookieContractYears = (round: number) => {
	if (g.get("draftPickAutoContract")) {
		return getRookieContractLength(round);
	}
	// 2 years for 2nd round, 3 years for 1st round;
	return Math.min(4 - round, 2);
};

type RookieSalaries = ReturnType<typeof getRookieSalaries>;

type DraftClassContext = {
	numYearsAgo: number;
	tids: number[];
	rookieSalaries: RookieSalaries;
};

const getRookieContract = (
	round: number,
	pick: number,
	ctx: DraftClassContext,
): FlatContractInfo => ({
	amount: getRookieSalary({ round, pick }, ctx.rookieSalaries),
	exp: g.get("season") - ctx.numYearsAgo + getRookieContractYears(round),
	...(g.get("draftPickAutoContract") ? { rookie: true } : {}),
});

const setRookieContract = (
	p: PlayerWithoutKey,
	round: number,
	pick: number,
	ctx: DraftClassContext,
) => {
	if (round === 0) {
		// Guaranteed contracts for undrafted players are overwritten below
		p.contractDemand!.exp = -Infinity;
	} else {
		setContractDemand(p, getRookieContract(round, pick, ctx));
	}
	p.contractDemand!.temp = true;
};

// Undrafted players get round 0 and pick 0
const getDraftSlot = (i: number, numActiveTeams: number) => {
	const round = Math.floor(i / numActiveTeams) + 1;
	return round <= g.get("numDraftRounds")
		? { round, pick: (i % numActiveTeams) + 1 }
		: { round: 0, pick: 0 };
};

const developDraftedPlayer = (
	p: PlayerWithoutKey,
	i: number,
	ctx: DraftClassContext,
) => {
	const { numYearsAgo, tids } = ctx;
	const { round, pick } = getDraftSlot(i, tids.length);

	// Save these for later, because player.develop will overwrite them
	const { pot, ovr, skills } = p.ratings[0];
	develop(p, numYearsAgo, true);

	const tid = round === 0 ? -1 : tids[pick - 1]!;
	const year = g.get("season") - numYearsAgo;
	p.draft = { round, pick, tid, year, originalTid: tid, pot, ovr, skills };

	setRookieContract(p, round, pick, ctx);
};

// value is needed for ordering the historical draft class. This is value AT THE TIME OF THE DRAFT! Will be regenerated below for subsequent use.
const orderByDraftValue = (draftClass: PlayerWithoutKey[]) => {
	for (const p of draftClass) {
		setValueForOrdering(p);
	}
	return orderBy(draftClass, "value", "desc");
};

const generateDraftClass = async (
	numYearsAgo: number,
	activeTids: number[],
	rookieSalaries: RookieSalaries,
) => {
	const draftClass = await genPlayersWithoutSaving(g.get("season"), []);

	// Very rough simulation of a draft
	const ordered = orderByDraftValue(draftClass);
	const tids = [...activeTids];
	shuffle(tids);

	const ctx = { numYearsAgo, tids, rookieSalaries };
	for (const [i, p] of ordered.entries()) {
		developDraftedPlayer(p, i, ctx);
	}
	return ordered;
};

// Keep synced with Dropdown.js seasonsAndOldDrafts and addRelatives
const generateHistoricalDraftClasses = async (
	activeTids: number[],
	numPastSeasons: number,
	seasonOffset: number,
) => {
	const rookieSalaries = getRookieSalaries();
	const keptPlayers: PlayerWithoutKey[] = [];

	for (let years = numPastSeasons; years > seasonOffset; years--) {
		const draftClass = await generateDraftClass(
			years,
			activeTids,
			rookieSalaries,
		);
		keptPlayers.push(...draftClass);
	}

	return keptPlayers;
};

// Keep rookie contract, or no?
const keepsRookieContract = (p: PlayerWithoutKey) =>
	p.contractDemand!.exp >= g.get("season") && g.get("draftPickAutoContract");

const assignJerseyNumber = async (
	ctx: RosterContext,
	p: PlayerWithoutKey,
	tid: number,
) => {
	const jerseyNumbers = (ctx.teamJerseyNumbers[tid] ??= []);
	const retiredJerseyNumbers =
		ctx.teamsByTid[tid]?.retiredJerseyNumbers?.map((row) => row.number) ?? [];

	const jerseyNumber = await genJerseyNumber(
		p,
		jerseyNumbers,
		retiredJerseyNumbers,
	);
	setJerseyNumber(p, jerseyNumber);

	if (p.jerseyNumber !== undefined) {
		jerseyNumbers.push(p.jerseyNumber);
	}
};

const addPlayerToTeam = async (
	ctx: RosterContext,
	p: PlayerWithoutKey,
	tid: number,
) => {
	ctx.numPlayersByTid[tid]! += 1;
	p.tid = tid;
	await assignJerseyNumber(ctx, p, tid);

	if (keepsRookieContract(p)) {
		delete p.contractDemand!.temp;
	}

	ctx.players.push(p);
};

const LATE_ROUND_CUTOFFS = [1, 3, 5, 7];

// 87.5% for last year, 75% for 2 years ago, etc, and fewer for later rounds
const probStillOnDraftTeam = (p: PlayerWithoutKey) => {
	const { round } = p.draft;
	if (typeof round !== "number") {
		return 0;
	}

	const numYearsAgo = g.get("season") - p.draft.year;
	const prob = numYearsAgo < 8 ? (8 - numYearsAgo) / 8 : 0.125;
	return LATE_ROUND_CUTOFFS.reduce(
		(memo, cutoff) => (round > cutoff ? memo * 0.75 : memo),
		prob,
	);
};

const hasRosterSpot = (ctx: RosterContext, tid: number) =>
	ctx.numPlayersByTid[tid]! < getNumPlayersPerTeam();

const staysOnDraftTeam = (ctx: RosterContext, p: PlayerWithoutKey) =>
	p.draft.tid >= 0 &&
	Math.random() < probStillOnDraftTeam(p) &&
	hasRosterSpot(ctx, p.draft.tid);

// Drafted players kept with own team, with some probability
const keepDraftedPlayersOnOwnTeam = async (
	ctx: RosterContext,
	keptPlayers: PlayerWithoutKey[],
	numActiveTeams: number,
) => {
	const playersStayedOnOwnTeam = new Set<PlayerWithoutKey>();
	for (let i = 0; i < getNumPlayersPerTeam() * numActiveTeams; i++) {
		const p = keptPlayers[i]!;
		if (staysOnDraftTeam(ctx, p)) {
			await addPlayerToTeam(ctx, p, p.draft.tid);
			playersStayedOnOwnTeam.add(p);
		}
	}
	return keptPlayers.filter((p) => !playersStayedOnOwnTeam.has(p));
};

// Returns the players still available, or undefined when this team is full or cannot find anyone
const addBestAvailable = async (
	ctx: RosterContext,
	tid: number,
	available: PlayerWithoutKey[],
) => {
	if (!hasRosterSpot(ctx, tid)) {
		return;
	}

	const roster = ctx.players.filter((p) => p.tid === tid);
	const best = getBest(roster, available);
	if (!best) {
		console.log(tid, "can't find player");
		return;
	}

	const remaining = available.filter((p) => p !== best);
	await addPlayerToTeam(ctx, best, tid);
	return remaining;
};

const fillRosterPass = async (
	ctx: RosterContext,
	tids: number[],
	initialAvailable: PlayerWithoutKey[],
) => {
	let available = initialAvailable;
	let numTeamsDone = 0;
	for (const tid of tids) {
		const remaining = await addBestAvailable(ctx, tid, available);
		if (remaining) {
			available = remaining;
		} else {
			numTeamsDone += 1;
		}
	}
	return { available, numTeamsDone };
};

// Then add other players, up to the limit
const fillRostersWithBestAvailable = async (
	ctx: RosterContext,
	initialKeptPlayers: PlayerWithoutKey[],
	activeTids: number[],
) => {
	let pass = { available: initialKeptPlayers, numTeamsDone: 0 };
	do {
		// Random order tids, so no team is a superpower
		const tids = [...activeTids];
		shuffle(tids);
		pass = await fillRosterPass(ctx, tids, pass.available);
	} while (pass.numTeamsDone !== activeTids.length);

	return pass.available;
};

const addToFreeAgents = (
	ctx: RosterContext,
	numPlayersTradedAwayNormalized: Record<number, number>,
	p: PlayerWithoutKey | undefined,
) => {
	if (p === undefined) {
		return;
	}

	// So half will be eligible to retire after the first season
	p.yearsFreeAgent = Math.random() > 0.5 ? 1 : 0;

	setContractDemand(p, {
		amount: g.get("minContract"),
		exp: g.get("season"),
		temp: true,
	});
	playerAddToFreeAgents(p, numPlayersTradedAwayNormalized, "noContractToEnd");
	ctx.players.push(p);
};

type AddFreeAgent = (p: PlayerWithoutKey | undefined) => void;

// POSITION_COUNTS exists, so use it to keep a balanced list of free agents
const addBalancedFreeAgents = (
	add: AddFreeAgent,
	keptPlayers: PlayerWithoutKey[],
	maxNumFreeAgents: number,
) => {
	const positionCountsSum = Object.values(POSITION_COUNTS).reduce(
		(sum, count) => sum + count,
		0,
	);
	const groupedPlayers = Object.groupBy(keptPlayers, (p) => p.ratings[0].pos);

	for (const pos of Object.keys(groupedPlayers)) {
		const share = (maxNumFreeAgents * positionCount(pos)!) / positionCountsSum;
		for (let i = 0; i < Math.round(share); i++) {
			add(groupedPlayers[pos]![i]);
		}
	}
};

// The number of players traded away is all 0 for a new league
const addFreeAgentPlayers = (
	ctx: RosterContext,
	keptPlayers: PlayerWithoutKey[],
	activeTids: number[],
) => {
	const maxNumFreeAgents = Math.round(
		(activeTids.length / 3) * g.get("maxRosterSize"),
	);
	const numTradedAway = zeroByTid(activeTids);
	const add: AddFreeAgent = (p) => addToFreeAgents(ctx, numTradedAway, p);

	if (Object.keys(POSITION_COUNTS).length > 0) {
		addBalancedFreeAgents(add, keptPlayers, maxNumFreeAgents);
		return;
	}

	for (let i = 0; i < maxNumFreeAgents; i++) {
		add(keptPlayers[i]);
	}
};

const zeroByTid = (tids: number[]) => {
	const zeros: Record<number, number> = {};
	for (const tid of tids) {
		zeros[tid] = 0;
	}
	return zeros;
};

type TeamInfo = Pick<Team, "tid" | "retiredJerseyNumbers">;

// Keep track of number of players on each team
const createRosterContext = (
	activeTids: number[],
	teams: TeamInfo[],
): RosterContext => ({
	players: [],
	teamsByTid: groupByUnique(teams, "tid"),
	numPlayersByTid: zeroByTid(activeTids),
	teamJerseyNumbers: {},
});

// Needed for sorting the keptPlayers array and inside getBest
const sortByValue = (players: PlayerWithoutKey[]) => {
	for (const p of players) {
		setValueForOrdering(p);
	}
	players.sort((a, b) => b.value - a.value);
};

const assignPlayersToTeams = async (
	ctx: RosterContext,
	keptPlayers: PlayerWithoutKey[],
	activeTids: number[],
) => {
	const stillAvailable = await keepDraftedPlayersOnOwnTeam(
		ctx,
		keptPlayers,
		activeTids.length,
	);
	return fillRostersWithBestAvailable(ctx, stillAvailable, activeTids);
};

type RandomPlayersInputs = { activeTids: number[]; teams: TeamInfo[] };

const generateKeptPlayers = async (activeTids: number[]) => {
	const seasonOffset = g.get("phase") >= PHASE.RESIGN_PLAYERS ? -1 : 0;
	const numPastSeasons = getSeasonsSimmed() + seasonOffset;
	const keptPlayers = await generateHistoricalDraftClasses(
		activeTids,
		numPastSeasons,
		seasonOffset,
	);

	// (g.get("maxRosterSize") + 1) for wiggle room (need min contract FAs sometimes)
	if (keptPlayers.length < (g.get("maxRosterSize") + 1) * activeTids.length) {
		throw new Error("Not enough players!");
	}
	return keptPlayers;
};

export const createRandomPlayers = async (inputs: RandomPlayersInputs) => {
	const { activeTids } = inputs;
	const keptPlayers = await generateKeptPlayers(activeTids);
	sortByValue(keptPlayers);

	const ctx = createRosterContext(activeTids, inputs.teams);
	const unplaced = await assignPlayersToTeams(ctx, keptPlayers, activeTids);
	addFreeAgentPlayers(ctx, unplaced, activeTids);

	return ctx.players;
};
