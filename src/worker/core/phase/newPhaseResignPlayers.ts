import { PHASE, PLAYER } from "../../../common/constants.ts";
import { POSITION_COUNTS, positionCount } from "@fne/football";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import logEvent from "../../util/logEvent.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { PhaseReturn } from "../../../common/types/phase.ts";
import type { Player } from "../../../common/types/player.ts";
import {
	getContractDemand,
	getContractSummaryOrThrow,
} from "../contract/index.ts";
import { orderBy } from "../../../common/utils.ts";
import { last } from "@fne/kernel";
import {
	getContractExp,
	getCurrentContract,
} from "../../../common/contracts.ts";
import { getNumPlayersTradedAwayNormalizedAll } from "../player/getNumPlayersTradedAwayNormalized.ts";
import { ValueChangeCalculator } from "../team/ValueChangeCalculator.ts";
import { autoPlayStopsAt } from "../league/autoPlay.ts";
import { capCeiling, withTraitYears } from "../executive/index.ts";
import {
	leagueContractBounds,
	resignSkipProbability,
	resignSlack,
	resignWalkProbability,
	strategyResignSlack,
} from "../team/retention.ts";
import { KEY_POSITIONS_NEEDED } from "../freeAgents/canSign.ts";
import { fillReserveOf, loadClubSituations } from "../team/clubSituation.ts";
import { getContractStartSeason } from "../../util/getContractStartSeason.ts";
import cancelAll from "../contractNegotiation/cancelAll.ts";
import create from "../contractNegotiation/create.ts";
import { enterUndraftedCollegeClass } from "../draft/collegeClasses.ts";
import genPlayers from "../draft/genPlayers.ts";
import { normalizeContractDemands } from "../freeAgents/normalizeContractDemands.ts";
import setGameAttributes from "../league/setGameAttributes.ts";
import addToFreeAgents from "../player/addToFreeAgents.ts";
import develop from "../player/develop.ts";
import moodInfo from "../player/moodInfo.ts";
import remove from "../player/remove.ts";
import sign from "../player/sign.ts";
import updateValues from "../player/updateValues.ts";
import getPayroll from "../team/getPayroll.ts";

// One in ten deals that both sides want falls through in a hard cap league
const HARD_CAP_WALK_PROBABILITY = 0.1;

// open is the players a position still lacks. A team that has fewer signed players at a key position than the roster rules ask for does not let the one it has walk.
const fillsKeyNeed = (pos: string, open: number | undefined) => {
	const needed = KEY_POSITIONS_NEEDED[pos];
	const depth = positionCount(pos);
	return (
		needed !== undefined &&
		depth !== undefined &&
		open !== undefined &&
		open > depth - needed
	);
};

// Whether the user negotiates for this team in this phase, instead of the AI deciding for it
const userNegotiates = (tid: number) =>
	g.get("userTids").includes(tid) &&
	(!local.autoPlayUntil ||
		autoPlayStopsAt(
			local.autoPlayUntil,
			g.get("season"),
			PHASE.RESIGN_PLAYERS,
		)) &&
	!g.get("spectator");

const FREE_AGENCY_DAYS = 30;

type PositionInfo = Record<
	string,
	{
		count: number;
		maxValue: number;
	}
>;

type ResignContext = {
	conditions: Conditions;
	hardCap: boolean;
	numPlayersTradedAwayNormalized: TradedAway;
	valueOf: (p: Player) => number;
	positionInfoByTid: Map<number, PositionInfo>;
	signedCountByTid: Map<number, number>;
	payrollsByTid: Map<number, number>;
	valueChangeCalculator: ValueChangeCalculator;
	traits: Awaited<ReturnType<ValueChangeCalculator["getTraits"]>>;
	clubs: Awaited<ReturnType<typeof loadClubSituations>>;
	contractBounds: ReturnType<typeof leagueContractBounds>;
	contractStart: number;
};

type AiResignSituation = {
	contract: ReturnType<typeof getContractDemand>;
	payroll: number | undefined;
	positionInfo: PositionInfo | undefined;
	pos: string;
	teamTraits: ReturnType<ResignContext["traits"]["forTeam"]>;
	drafted: boolean;
	club: ReturnType<ResignContext["clubs"]["get"]>;
	signedCount: number;
	keyNeed: boolean;
	ceiling: number;
};

// Clear any negotiations that still somehow exist, except if it's a re-signing negotiation for the user, because that could be from a prior failed attempt to run this function and we want to keep those guys. (Would rather have phase updates be transactional, but oh well.)
const clearStaleNegotiations = async () => {
	const existingNegotiations = await idb.cache.negotiations.getAll();
	const userTids = g.get("userTids");
	for (const negotiation of existingNegotiations) {
		if (negotiation.resigning && userTids.includes(negotiation.tid)) {
			continue;
		}

		await idb.cache.negotiations.delete(negotiation.pid);
	}
};

type TradedAway = Awaited<
	ReturnType<typeof getNumPlayersTradedAwayNormalizedAll>
>;

const releaseToFreeAgency = (
	p: Player,
	numPlayersTradedAwayNormalized: TradedAway,
) => addToFreeAgents(p, numPlayersTradedAwayNormalized, "noContractToEnd");

const loadUndraftedPlayers = async (repeatSeasonType: string | undefined) => {
	if (repeatSeasonType || g.get("forceHistoricalRosters")) {
		return [];
	}
	const players = await idb.cache.players.indexGetAll(
		"playersByDraftYearRetiredYear",
		[[g.get("season")], [g.get("season"), Infinity]],
	);
	return players.filter((p) => p.tid === PLAYER.UNDRAFTED);
};

// Reset contract demands of current free agents and undrafted players
const resetFreeAgentDemands = async (repeatSeasonType: string | undefined) => {
	// KeyRange only works because PLAYER.UNDRAFTED is -2 and PLAYER.FREE_AGENT is -1
	const existingFreeAgents = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.FREE_AGENT,
	);
	await enterUndraftedCollegeClass();
	const undrafted = await loadUndraftedPlayers(repeatSeasonType);

	const numPlayersTradedAwayNormalized =
		await getNumPlayersTradedAwayNormalizedAll();
	const playersToMakeFreeAgents = [...existingFreeAgents, ...undrafted];
	for (const p of playersToMakeFreeAgents) {
		releaseToFreeAgency(p, numPlayersTradedAwayNormalized);
	}
	await idb.cache.players.putAll(playersToMakeFreeAgents);
	return numPlayersTradedAwayNormalized;
};

// In football a team judges its own players by its scouting. The other sports still read the true value.
const getPerceivedValues = async (
	players: Player[],
	valueChangeCalculator: ValueChangeCalculator,
) => {
	const perceivedValues = new Map<number, number>();
	for (const p of players) {
		const perception = await valueChangeCalculator.getPerception(p.tid, p);
		perceivedValues.set(p.pid, perception.value);
	}
	return perceivedValues;
};

const sortExpiringPids = (players: Player[], valueOf: (p: Player) => number) =>
	orderBy(
		players.filter((p) => getContractSummaryOrThrow(p).exp <= g.get("season")),
		[
			"tid",
			(p) => {
				return p.draft.year === g.get("season") ? 1 : -1;
			},
			valueOf,
		],
		["asc", "desc", "desc"],
	).map((p) => p.pid);

const recordSignedAtPosition = (
	positionInfo: PositionInfo | undefined,
	pos: string,
	value: number,
) => {
	if (positionInfo !== undefined && positionInfo[pos] !== undefined) {
		positionInfo[pos].count -= 1;
		if (value > positionInfo[pos].maxValue) {
			positionInfo[pos].maxValue = value;
		}
	}
};

const blankPositionInfo = (): PositionInfo =>
	Object.fromEntries(
		Object.entries(POSITION_COUNTS).map(([pos, count]) => [
			pos,
			{ count, maxValue: 0 },
		]),
	);

// Figure out how many players are needed at each position, beyond who is already signed
const getPositionInfoByTid = (
	signedPlayers: Player[],
	valueOf: (p: Player) => number,
) => {
	const positionInfoByTid = new Map<number, PositionInfo>();
	if (Object.keys(POSITION_COUNTS).length === 0) {
		return positionInfoByTid;
	}
	for (let tid = 0; tid < g.get("numTeams"); tid++) {
		positionInfoByTid.set(tid, blankPositionInfo());
	}

	// Only players signed beyond this season, so no expiring contracts and no hard cap rookies
	for (const p of signedPlayers) {
		const positionInfo = positionInfoByTid.get(p.tid);
		recordSignedAtPosition(positionInfo, last(p.ratings).pos, valueOf(p));
	}
	return positionInfoByTid;
};

const getSignedCountByTid = (signedPlayers: Player[]) => {
	const signedCountByTid = new Map<number, number>();
	for (const p of signedPlayers) {
		signedCountByTid.set(p.tid, (signedCountByTid.get(p.tid) ?? 0) + 1);
	}
	return signedCountByTid;
};

const getPayrollsByTid = async (hardCap: boolean) => {
	const payrollsByTid = new Map<number, number>();

	if (hardCap) {
		for (let tid = 0; tid < g.get("numTeams"); tid++) {
			// Payroll for next season, so it doesn't include expiring contracts or unsigned draft picks. Explicit season because the phase isn't updated to RESIGN_PLAYERS until after this function, so the default payroll season would still be this season.
			payrollsByTid.set(tid, await getPayroll(tid, g.get("season") + 1));
		}
	}
	return payrollsByTid;
};

const halveDraftPickDemand = (
	contractDemand: ReturnType<typeof getContractDemand>,
) => {
	contractDemand.amount /= 2;

	if (contractDemand.amount < g.get("minContract")) {
		contractDemand.amount = g.get("minContract");
	} else {
		contractDemand.amount = helpers.roundContract(contractDemand.amount);
	}

	contractDemand.rookie = true;
};

const startUserNegotiation = async (p: Player, ctx: ResignContext) => {
	// Releasing him makes him a free agent, so the team he negotiates with is read first
	const tid = p.tid;
	releaseToFreeAgency(p, ctx.numPlayersTradedAwayNormalized);

	await idb.cache.players.put(p);
	const info = await create(p.pid, true, tid);

	if (typeof info !== "string") {
		await idb.cache.negotiations.add(info);
		return;
	}
	logEvent(
		{ type: "refuseToSign", text: info, pids: [p.pid], tids: [tid] },
		ctx.conditions,
	);
};

type Club = AiResignSituation["club"];
type TeamTraits = AiResignSituation["teamTraits"];

const getResignCeiling = (
	club: Club,
	keyNeed: boolean,
	teamTraits: TeamTraits,
	signedCount: number,
) => {
	if (club === undefined || keyNeed) {
		return capCeiling(g.get("salaryCap"), teamTraits);
	}
	const ceiling = capCeiling(
		g.get("salaryCap"),
		teamTraits,
		club.marketReserve,
	);
	return ceiling - fillReserveOf(signedCount);
};

const getTeamSide = (p: Player, ctx: ResignContext) => {
	const teamTraits = ctx.traits.forTeam(p.tid);
	return {
		payroll: ctx.payrollsByTid.get(p.tid),
		positionInfo: ctx.positionInfoByTid.get(p.tid),
		pos: last(p.ratings).pos,
		teamTraits,
		drafted: teamTraits?.draftedByGm(p.draft) ?? false,
		club: ctx.clubs.get(p.tid),
		signedCount: ctx.signedCountByTid.get(p.tid) ?? 0,
	};
};

const getAiResignSituation = (
	p: Player,
	contractDemand: ReturnType<typeof getContractDemand>,
	ctx: ResignContext,
): AiResignSituation => {
	const side = getTeamSide(p, ctx);
	const { club, pos, positionInfo, teamTraits, signedCount } = side;

	// A football club also keeps its market's reserve and the cost of filling the roster at the minimum, except for a player it needs at a key position
	const keyNeed =
		club !== undefined && fillsKeyNeed(pos, positionInfo?.[pos]?.count);
	const ceiling = getResignCeiling(club, keyNeed, teamTraits, signedCount);

	return { ...side, contract: { ...contractDemand }, keyNeed, ceiling };
};

const positionFilled = (s: AiResignSituation, value: number) => {
	const info = s.positionInfo?.[s.pos];
	return info !== undefined && info.count <= 0 && info.maxValue > value;
};

// Always signs rookies, and otherwise does not go beyond cap or roster needs by position
const hardCapAllowsResign = (
	p: Player,
	draftPick: boolean,
	s: AiResignSituation,
	ctx: ResignContext,
) => {
	if (s.payroll === undefined) {
		throw new Error("Payroll should always be defined if there is a hard cap");
	}
	if (draftPick) {
		return true;
	}
	return (
		s.contract.amount + s.payroll <= s.ceiling &&
		!positionFilled(s, ctx.valueOf(p))
	);
};

// More randomness if hard cap. In football the chance follows the player's mood, the team's cap and how the team rates him.
const getWalkProbability = (
	p: Player,
	probWilling: number,
	s: AiResignSituation,
	ctx: ResignContext,
) => {
	if (s.club === undefined || s.payroll === undefined) {
		return HARD_CAP_WALK_PROBABILITY;
	}
	if (s.keyNeed) {
		return 0;
	}
	return resignWalkProbability({
		probWilling,
		capUse: (s.contract.amount + s.payroll) / s.ceiling,
		value: ctx.valueOf(p),
	});
};

const evaluateWithoutPlayer = (p: Player, ctx: ResignContext) =>
	ctx.valueChangeCalculator.evaluate({
		tid: p.tid,
		pidsAdd: [],
		pidsRemove: [p.pid],
		dpidsAdd: [],
		dpidsRemove: [],
		tradingPartnerTid: undefined,
	});

// Skip re-signing some low value players, otherwise teams fill up their rosters too readily
const skipsBadPlayer = (s: AiResignSituation) =>
	s.contract.amount < g.get("minContract") * 2 &&
	Math.random() < resignSkipProbability(s.drafted, s.teamTraits);

const slackFor = (p: Player, s: AiResignSituation, ctx: ResignContext) =>
	resignSlack(s.drafted, s.teamTraits) +
	strategyResignSlack(
		s.club && {
			age: ctx.contractStart - p.born.year,
			strategy: s.club.strategy,
		},
	);

// Only a hard cap league rolls for a deal to fall through
const holdsWalkRoll = (
	p: Player,
	probWilling: number,
	s: AiResignSituation,
	ctx: ResignContext,
) => !ctx.hardCap || Math.random() > getWalkProbability(p, probWilling, s, ctx);

// The player must be willing to sign (includes draft picks and first year after expansion, from moodInfo), and the team must be better off with him than without
const teamWantsToResign = async (
	p: Player,
	draftPick: boolean,
	s: AiResignSituation,
	ctx: ResignContext,
) => {
	const mood = await moodInfo(p, p.tid, {
		contractAmount: s.contract.amount,
	});

	if (!mood.willing) {
		return false;
	}
	const dv = await evaluateWithoutPlayer(p, ctx);
	const skipBadPlayer = skipsBadPlayer(s);

	const dealHolds = holdsWalkRoll(p, mood.probWilling, s, ctx);

	return draftPick || (dv < slackFor(p, s, ctx) && !skipBadPlayer && dealHolds);
};

const contractToSign = (p: Player, s: AiResignSituation, ctx: ResignContext) =>
	s.contract.rookie
		? s.contract
		: withTraitYears(
				s.contract,
				p.pid,
				s.teamTraits,
				ctx.contractBounds,
				s.club && {
					age: ctx.contractStart - p.born.year,
					start: ctx.contractStart,
				},
			);

const signResignedPlayer = async (
	p: Player,
	s: AiResignSituation,
	ctx: ResignContext,
) => {
	await sign(p, p.tid, contractToSign(p, s, ctx), PHASE.RESIGN_PLAYERS);

	recordSignedAtPosition(s.positionInfo, s.pos, ctx.valueOf(p));
	ctx.signedCountByTid.set(p.tid, s.signedCount + 1);

	if (s.payroll !== undefined) {
		ctx.payrollsByTid.set(p.tid, s.contract.amount + s.payroll);
	}

	// Need to recompute team value stuff now that a player was signed
	ctx.valueChangeCalculator.invalidateCache({ teams: [p.tid] });
};

const shouldResign = async (
	p: Player,
	draftPick: boolean,
	s: AiResignSituation,
	ctx: ResignContext,
) =>
	(!ctx.hardCap || hardCapAllowsResign(p, draftPick, s, ctx)) &&
	(await teamWantsToResign(p, draftPick, s, ctx));

const decideAiResign = async (
	p: Player,
	contractDemand: ReturnType<typeof getContractDemand>,
	draftPick: boolean,
	ctx: ResignContext,
) => {
	const s = getAiResignSituation(p, contractDemand, ctx);

	if (await shouldResign(p, draftPick, s, ctx)) {
		await signResignedPlayer(p, s, ctx);
	} else {
		releaseToFreeAgency(p, ctx.numPlayersTradedAwayNormalized);
	}

	await idb.cache.players.put(p);
};

// Re-fetch players, because normalizeContractDemands might have changed some objects
const resolveExpiringPlayer = async (pid: number, ctx: ResignContext) => {
	const p = await idb.cache.players.get(pid);
	if (!p) {
		return;
	}

	const contractDemand = getContractDemand(p);
	const draftPick = p.draft.year === g.get("season");
	if (draftPick && !g.get("draftPickAutoContract")) {
		halveDraftPickDemand(contractDemand);
	}

	if (userNegotiates(p.tid)) {
		await startUserNegotiation(p, ctx);
	} else {
		await decideAiResign(p, contractDemand, draftPick, ctx);
	}
};

const developFutureDraftClass = async (
	draftProspects: Player[],
	draftYear: number,
) => {
	for (const p of draftProspects) {
		if (p.draft.year !== draftYear) {
			continue;
		}

		develop(p, 0);

		await updateValues(p);
		await idb.cache.players.put(p);
	}
};

// Bump up age of draft prospects, so they stay the same
const keepProspectsTheSameAge = async (draftProspects: Player[]) => {
	for (const p of draftProspects) {
		p.draft.year += 1;
		p.born.year += 1;
		last(p.ratings).season += 1;
		await updateValues(p);
	}
	await idb.cache.players.putAll(draftProspects);
};

const advanceDraftClasses = async (draftProspects: Player[]) => {
	// Bump up future draft classes (not simultaneous so tid updates don't cause race conditions)
	await developFutureDraftClass(draftProspects, g.get("season") + 1);
	await developFutureDraftClass(draftProspects, g.get("season") + 2);

	// Generate a new draft class, while leaving existing players in that draft class in place
	await genPlayers(g.get("season") + 3);
};

const updateDraftProspects = async (repeatSeasonType: string | undefined) => {
	const draftProspects = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.UNDRAFTED,
	);

	if (repeatSeasonType === "players") {
		await keepProspectsTheSameAge(draftProspects);
	} else {
		await advanceDraftClasses(draftProspects);
	}

	// Delete any old undrafted players that still somehow exist
	const old = draftProspects.filter((p) => p.draft.year <= g.get("season"));
	await remove(old.map((p) => p.pid));
};

// By now every expiring player has a contract demand and no current contract.
const getSignedPlayers = async () =>
	(await idb.cache.players.indexGetAll("playersByTid", [0, Infinity])).filter(
		(p) => {
			const current = getCurrentContract(p);
			return current !== undefined && getContractExp(current) > g.get("season");
		},
	);

type ResignBase = Pick<
	ResignContext,
	| "conditions"
	| "numPlayersTradedAwayNormalized"
	| "valueOf"
	| "valueChangeCalculator"
>;

const buildResignContext = async (base: ResignBase): Promise<ResignContext> => {
	const hardCap = g.get("salaryCapType") === "hard";

	const signedPlayers = await getSignedPlayers();
	const positionInfoByTid = getPositionInfoByTid(signedPlayers, base.valueOf);
	const signedCountByTid = getSignedCountByTid(signedPlayers);
	const payrollsByTid = await getPayrollsByTid(hardCap);

	return {
		...base,
		hardCap,
		positionInfoByTid,
		signedCountByTid,
		payrollsByTid,
		traits: await base.valueChangeCalculator.getTraits(),
		clubs: await loadClubSituations(),
		contractBounds: leagueContractBounds(),
		contractStart: getContractStartSeason(),
	};
};

// Re-sign players on user's team, and some AI players
const getExpiringPids = async (
	valueChangeCalculator: ValueChangeCalculator,
) => {
	const players = await idb.cache.players.indexGetAll("playersByTid", [
		0,
		Infinity,
	]);

	const perceivedValues = await getPerceivedValues(
		players,
		valueChangeCalculator,
	);
	const valueOf = (p: Player) => perceivedValues.get(p.pid) ?? p.value;

	return { expiringPids: sortExpiringPids(players, valueOf), valueOf };
};

const prepareResigning = async (
	repeatSeasonType: string | undefined,
	conditions: Conditions,
) => {
	const numPlayersTradedAwayNormalized =
		await resetFreeAgentDemands(repeatSeasonType);
	const valueChangeCalculator = new ValueChangeCalculator();
	const { expiringPids, valueOf } = await getExpiringPids(
		valueChangeCalculator,
	);
	await normalizeContractDemands({
		type: "includeExpiringContracts",
	});
	await cancelAll();

	const base = { conditions, numPlayersTradedAwayNormalized, valueOf };
	const ctx = await buildResignContext({ ...base, valueChangeCalculator });
	return { ctx, expiringPids };
};

const resignExpiringPlayers = async (
	repeatSeasonType: string | undefined,
	conditions: Conditions,
) => {
	const { ctx, expiringPids } = await prepareResigning(
		repeatSeasonType,
		conditions,
	);
	for (const pid of expiringPids) {
		await resolveExpiringPlayer(pid, ctx);
	}
};

const resignPhaseReturn = (): PhaseReturn => ({
	redirect: {
		url: helpers.leagueUrl(["negotiation"]),
		text: "Re-sign players",
	},
	updateEvents: ["playerMovement"],
});

const newPhaseResignPlayers = async (
	conditions: Conditions,
): Promise<PhaseReturn> => {
	// In case some weird situation results in games still in the schedule, clear them
	await idb.cache.schedule.clear();
	await clearStaleNegotiations();

	const repeatSeasonType = g.get("repeatSeason")?.type;
	await resignExpiringPlayers(repeatSeasonType, conditions);
	await updateDraftProspects(repeatSeasonType);

	// Set daysLeft here because this is "basically" free agency, so some functions based on daysLeft need to treat it that way (such as the trade AI being more reluctant)
	await setGameAttributes({ daysLeft: FREE_AGENCY_DAYS });

	return resignPhaseReturn();
};

export default newPhaseResignPlayers;
