import { clamp } from "@fne/kernel";
import genPicks from "./genPicks.ts";
import logLotteryChances from "./logLotteryChances.ts";
import logLotteryWinners from "./logLotteryWinners.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type {
	DraftLotteryResult,
	DraftPickWithoutKey,
	DraftPick,
} from "../../../common/types/draft.ts";
import type {
	DraftType,
	GameAttributesLeague,
} from "../../../common/types/gameAttributes.ts";
import type { Team } from "../../../common/types/team.ts";
import genOrderGetPicks from "./genOrderGetPicks.ts";
import getTeamsByRound from "./getTeamsByRound.ts";
import { COLA_ALPHA, PHASE } from "../../../common/constants.ts";
import getNumPlayoffTeams from "../season/getNumPlayoffTeams.ts";
import { getNumColaLotteryTeams, updateColaAfterLottery } from "./cola.ts";
import { shuffle } from "../../../common/random.ts";
import { simLottery } from "./draftLottery.ts";
import { assertDefined } from "../../../common/utils.ts";
import setGameAttributes from "../league/setGameAttributes.ts";

type MyDraftLotteryResult<Completed extends boolean> =
	DraftLotteryResult<Completed> & {
		draftType: Exclude<
			DraftType,
			"random" | "noLottery" | "noLotteryReverse" | "freeAgents"
		>;
	};

// The generic and export are because sometimes we want the result of this function to support unrealized picks, like showing an incomplete draft lottery in the UI, and it's just easier to define that type here
export type GenOrderResult<Completed extends boolean> = {
	draftLotteryResult: MyDraftLotteryResult<Completed> | undefined;
	draftPicks: DraftPick[];
};

const LOTTERY_DRAFT_TYPES = [
	"nba1994",
	"nba2019",
	"coinFlip",
	"randomLottery",
	"randomLotteryFirst3",
	"nba1990",
	"nhl2017",
	"nhl2021",
	"mlb2022",
	"custom",
	"cola",
] as const;

type LotteryInfo = { numToPick: number; chances: number[] };

const fixedLotteryInfo = (numToPick: number, chances: number[]) => () => ({
	numToPick,
	chances: [...chances],
});

const LOTTERY_INFO_BUILDERS: Partial<
	Record<DraftType, (numNonPlayoffTeams: number) => LotteryInfo>
> = {
	coinFlip: fixedLotteryInfo(2, [1, 1, 0]),
	randomLottery: (numNonPlayoffTeams) => ({
		numToPick: numNonPlayoffTeams,
		chances: [1],
	}),
	randomLotteryFirst3: fixedLotteryInfo(3, [1]),
	nba1990: (numNonPlayoffTeams) => {
		const chances = [];
		for (let i = numNonPlayoffTeams; i > 0; i--) {
			chances.push(i);
		}

		return {
			numToPick: 3,
			chances,
		};
	},
	nba1994: fixedLotteryInfo(
		3,
		[250, 199, 156, 119, 88, 63, 43, 28, 17, 11, 8, 7, 6, 5],
	),
	nba2019: fixedLotteryInfo(
		4,
		[140, 140, 140, 125, 105, 90, 75, 60, 45, 30, 20, 15, 10, 5],
	),
	nhl2017: fixedLotteryInfo(
		3,
		[185, 135, 115, 95, 85, 75, 65, 60, 50, 35, 30, 25, 20, 15, 10],
	),
	nhl2021: fixedLotteryInfo(
		2,
		[185, 135, 115, 95, 85, 75, 65, 60, 50, 35, 30, 25, 20, 15, 5, 5],
	),
	mlb2022: fixedLotteryInfo(
		6,
		[
			1650, 1650, 1650, 1325, 1000, 750, 550, 390, 270, 180, 140, 110, 90, 76,
			62, 48, 36, 23,
		],
	),
	custom: () => ({
		numToPick: g.get("draftLotteryCustomNumPicks"),
		chances: [...g.get("draftLotteryCustomChances")],
	}),
	// Placeholder chances, will be filled with real values later
	cola: fixedLotteryInfo(4, [1]),
};

// chances does not have to be the perfect length. If chances is too long for numNonPlayoffTeams, it will be truncated. If it's too short, the last entry will be repeated until it's long enough.
const getLotteryInfo = (
	draftType: DraftType,
	numNonPlayoffTeams: number,
): LotteryInfo => {
	const build = LOTTERY_INFO_BUILDERS[draftType];
	if (!build) {
		throw new Error(`Unsupported draft type "${draftType}"`);
	}
	return build(numNonPlayoffTeams);
};

const LOTTERY_DRAFT_TYPE_SET = new Set<unknown>(LOTTERY_DRAFT_TYPES);

export const draftHasLottery = (
	draftType: unknown,
): draftType is (typeof LOTTERY_DRAFT_TYPES)[number] => {
	return LOTTERY_DRAFT_TYPE_SET.has(draftType);
};

export const getNumToPick = (
	draftType: DraftType | "dummy" | undefined,
	numLotteryTeams: number,
) => {
	if (draftHasLottery(draftType)) {
		return getLotteryInfo(draftType, numLotteryTeams).numToPick;
	}

	return 0;
};

// For teams sorted in order going into the draft (worst team first, see getTeamsByRound), how are picks in a round assigned to them?
// lottery: Some of the first picks are assigned by the lottery, the rest are in the same order as the teams
// same: Same order as the teams
// reverse: Reverse order of the teams
// random: Random order
type RoundOrderRule = "lottery" | "same" | "reverse" | "random";

export const getRoundOrderRule = (
	draftType: DraftType,
	round: number,
): RoundOrderRule => {
	if (draftType === "random") {
		return "random";
	}

	if (draftType === "noLotteryReverse") {
		return "reverse";
	}

	if (round === 1) {
		return draftHasLottery(draftType) ? "lottery" : "same";
	}

	return "same";
};

type LotteryTeam = Pick<Team, "tid" | "draftLottery">;
type LotteryDraftType = (typeof LOTTERY_DRAFT_TYPES)[number];

const getTeamColaChances = (
	t: LotteryTeam,
	draftPicksIndexed: DraftPickWithoutKey[][],
	addAlpha: number,
) => {
	// Traded picks are not eligible for the lottery
	const currentTid = draftPicksIndexed[t.tid]?.[1]?.tid;
	if (currentTid !== t.tid) {
		return 0;
	}

	const teamInfo = t.draftLottery?.type === "cola" ? t.draftLottery : undefined;

	if (teamInfo?.optOut) {
		return 0;
	}

	return (teamInfo?.chances ?? 0) + addAlpha;
};

const getColaChances = (
	lotteryTeams: LotteryTeam[],
	draftPicksIndexed: DraftPickWithoutKey[][],
) => {
	// If the playoffs aren't over yet, then we haven't yet added COLA_ALPHA to all the lottery teams
	const addAlpha = g.get("phase") <= PHASE.PLAYOFFS ? COLA_ALPHA : 0;

	return lotteryTeams.map((t) =>
		getTeamColaChances(t, draftPicksIndexed, addAlpha),
	);
};

const fitChancesToTeams = (chances: number[], numLotteryTeams: number) => {
	if (numLotteryTeams < chances.length) {
		return chances.slice(0, numLotteryTeams);
	}
	while (numLotteryTeams > chances.length) {
		chances.push(chances.at(-1)!);
	}
	return chances;
};

const getNumLotteryTeams = (
	draftType: LotteryDraftType,
	numFirstRoundTeams: number,
	numPlayoffTeams: number,
	numToPick: number,
) => {
	if (draftType === "cola") {
		return getNumColaLotteryTeams();
	}
	return clamp(
		numFirstRoundTeams - numPlayoffTeams,
		numToPick,
		draftType === "coinFlip" ? numToPick : numFirstRoundTeams,
	);
};

type LotteryChancesParams = {
	draftType: LotteryDraftType;
	firstRoundTeams: LotteryTeam[];
	draftPicksIndexed: DraftPickWithoutKey[][];

	// The number of lottery teams depends on the playoff settings, which are from this season. Only needed for a hypothetical future draft.
	season?: number;
};

const resolveLotterySize = async (
	draftType: LotteryDraftType,
	numFirstRoundTeams: number,
	season: number,
) => {
	const { numPlayoffTeams } = await getNumPlayoffTeams(season);
	const info = getLotteryInfo(draftType, numFirstRoundTeams - numPlayoffTeams);
	if (numFirstRoundTeams < info.numToPick) {
		throw new NotEnoughTeamsError(numFirstRoundTeams, draftType);
	}
	const numLotteryTeams = await getNumLotteryTeams(
		draftType,
		numFirstRoundTeams,
		numPlayoffTeams,
		info.numToPick,
	);
	return { info, numLotteryTeams };
};

// Lottery chances for each lottery team. firstRoundTeams must already be sorted in lottery order (worst team first). This does not account for dividing chances over tied teams
export const getLotteryChances = async (params: LotteryChancesParams) => {
	const { draftType, firstRoundTeams, draftPicksIndexed } = params;
	const { info, numLotteryTeams } = await resolveLotterySize(
		draftType,
		firstRoundTeams.length,
		params.season ?? g.get("season"),
	);
	const lotteryTeams = firstRoundTeams.slice(0, numLotteryTeams);
	const chances = fitChancesToTeams(
		draftType === "cola"
			? getColaChances(lotteryTeams, draftPicksIndexed)
			: info.chances,
		numLotteryTeams,
	);
	return { chances, numLotteryTeams, numToPick: info.numToPick };
};

export class NotEnoughTeamsError extends Error {
	constructor(numFirstRoundTeams: number, draftType: DraftType) {
		super(
			`Number of teams with draft picks (${numFirstRoundTeams}) is less than the minimum required for draft type "${draftType}"`,
		);
		this.name = "NotEnoughTeamsError";
	}
}

type TeamsByRoundResult = Awaited<ReturnType<typeof getTeamsByRound>>;
type OrderTeam = TeamsByRoundResult["teamsByRound"][number][number];
type RiggedLottery = GameAttributesLeague["riggedLottery"];

type GenOrderContext = {
	mock: boolean;
	conditions: Conditions | undefined;
	draftPicks: DraftPick[];
	draftPicksIndexed: DraftPickWithoutKey[][];
	firstRoundTeams: OrderTeam[];
	riggedLottery: RiggedLottery;
	draftType: DraftType;
};

type LotteryOutcome = {
	firstN: number[];
	numLotteryTeams: number;
	chances: number[];
};

const indexPicksByOriginalTeam = (draftPicks: DraftPick[]) => {
	const draftPicksIndexed: DraftPickWithoutKey[][] = [];
	for (const dp of draftPicks) {
		const tid = dp.originalTid;

		// Initialize to an array
		if (draftPicksIndexed[tid] === undefined) {
			draftPicksIndexed[tid] = [];
		}

		draftPicksIndexed[tid][dp.round] = dp;
	}
	return draftPicksIndexed;
};

const findRiggedIndex = (
	dpid: NonNullable<RiggedLottery>[number],
	ctx: GenOrderContext,
) => {
	if (typeof dpid !== "number") {
		return undefined;
	}
	const originalTid = ctx.draftPicks.find(
		(dp) => dp.dpid === dpid,
	)?.originalTid;
	if (originalTid === undefined) {
		return undefined;
	}
	const index = ctx.firstRoundTeams.findIndex(({ tid }) => tid === originalTid);
	return index >= 0 ? index : undefined;
};

// Identify chances indexes protected by riggedLottery
const getRiggedLotteryIndexes = (ctx: GenOrderContext) =>
	ctx.riggedLottery
		? ctx.riggedLottery.map((dpid) => findRiggedIndex(dpid, ctx))
		: undefined;

const logLotteryOdds = (ctx: GenOrderContext, chances: number[]) => {
	if (ctx.mock) {
		return;
	}
	const chanceTotal = Math.sumPrecise(chances);
	const chancePct = chances.map((c) => (c / chanceTotal) * 100);
	logLotteryChances(
		chancePct,
		ctx.firstRoundTeams,
		ctx.draftPicksIndexed,
		ctx.conditions,
	);
};

const runDraftLottery = async (
	ctx: GenOrderContext,
	draftType: LotteryDraftType,
): Promise<LotteryOutcome> => {
	const { numToPick, numLotteryTeams, chances } = await getLotteryChances({
		draftType,
		firstRoundTeams: ctx.firstRoundTeams,
		draftPicksIndexed: ctx.draftPicksIndexed,
	});

	// Pick first N picks based on chancesCumsum
	const riggedLotteryIndexes = getRiggedLotteryIndexes(ctx);
	const firstN = simLottery(chances, numToPick, riggedLotteryIndexes);
	logLotteryOdds(ctx, chances);

	return { firstN, numLotteryTeams, chances };
};

const reorderRoundsWithoutLottery = (
	draftType: DraftType,
	teamsByRound: OrderTeam[][],
) => {
	for (const [roundIndex, roundTeams] of teamsByRound.entries()) {
		const roundOrderRule = getRoundOrderRule(draftType, roundIndex + 1);
		if (roundOrderRule === "random") {
			shuffle(roundTeams);
		} else if (roundOrderRule === "reverse") {
			roundTeams.reverse();
		}
	}
};

const assignFirstRoundPick = (
	ctx: GenOrderContext,
	order: OrderTeam[],
	t: OrderTeam,
	dp: DraftPickWithoutKey,
	pick: number,
	announce: boolean,
) => {
	dp.pick = pick;
	order.push(t);

	if (announce && !ctx.mock) {
		const { firstRoundTeams, conditions } = ctx;
		logLotteryWinners(firstRoundTeams, dp.tid, t.tid, pick, conditions);
	}
};

// First round - lottery winners
const assignLotteryWinnerPicks = (
	ctx: GenOrderContext,
	firstN: number[],
	order: OrderTeam[],
) => {
	let pick = 1;
	for (const index of firstN) {
		const t = ctx.firstRoundTeams[index]!;
		const dp = ctx.draftPicksIndexed[t.tid]![1];

		if (dp !== undefined) {
			assignFirstRoundPick(ctx, order, t, dp, pick, true);
			pick += 1;
		}
	}
	return pick;
};

// First round - everyone else
const assignRemainingFirstRoundPicks = (
	ctx: GenOrderContext,
	lottery: LotteryOutcome,
	startPick: number,
	order: OrderTeam[],
) => {
	let pick = startPick;
	for (const [i, t] of ctx.firstRoundTeams.entries()) {
		const dp = lottery.firstN.includes(i)
			? undefined
			: ctx.draftPicksIndexed[t.tid]?.[1];

		if (dp) {
			const announce = pick <= lottery.numLotteryTeams;
			assignFirstRoundPick(ctx, order, t, dp, pick, announce);
			pick += 1;
		}
	}
};

const isLotteryPick = (dp: DraftPick, tid: number, numLotteryPicks: number) =>
	dp.originalTid === tid &&
	dp.round === 1 &&
	dp.pick > 0 &&
	dp.pick <= numLotteryPicks;

const toLotteryResultRow = (
	dp: DraftPick,
	firstRoundTeams: OrderTeam[],
	chances: number[],
) => {
	// For the original team
	const i = firstRoundTeams.findIndex((t2) => t2.tid === dp.originalTid);

	return {
		tid: dp.tid,
		originalTid: dp.originalTid,
		chances: chances[i]!,
		pick: dp.pick,
		dpid: dp.dpid,
	};
};

const getLotteryResultRows = (ctx: GenOrderContext, chances: number[]) =>
	ctx.firstRoundTeams // Start with teams in lottery order
		.map(({ tid }) =>
			// Keep only lottery picks
			ctx.draftPicks.find((dp) => isLotteryPick(dp, tid, chances.length)),
		)
		.filter((dp) => dp !== undefined) // Keep only lottery picks
		.map((dp) => {
			assertDefined(dp);
			return toLotteryResultRow(dp, ctx.firstRoundTeams, chances);
		});

const buildDraftLotteryResult = (
	ctx: GenOrderContext,
	draftType: LotteryDraftType,
	chances: number[],
): MyDraftLotteryResult<true> => ({
	season: g.get("season"),
	rigged: ctx.riggedLottery,
	result: getLotteryResultRows(ctx, chances),
	draftType,
});

// Rotate the tiebreaker each round, moving the 1st team to the end of the list once per round
const getTiebreakOrder = (
	teams: OrderTeam[],
	firstRoundOrderAfterLottery: OrderTeam[],
	roundIndex: number,
) => {
	const newOrder = firstRoundOrderAfterLottery.filter((t) => teams.includes(t));

	// Handle case where a team did not appear in the 1st round but does now, which probably never happens
	for (const t of teams) {
		if (!newOrder.includes(t)) {
			newOrder.push(t);
		}
	}

	for (let i = 0; i < roundIndex; i++) {
		const firstTeam = newOrder.shift();
		if (firstTeam) {
			newOrder.push(firstTeam);
		}
	}
	return newOrder;
};

// Handle tiebreakers for the 2nd+ round (1st is already done by getTeamsByRound, but 2nd can't be done until now because it depends on lottery results for basketball/football)
const applyRoundTiebreakers = (
	roundTeams: OrderTeam[],
	ties: TeamsByRoundResult["ties"],
	roundIndex: number,
	firstRoundOrderAfterLottery: OrderTeam[],
) => {
	const round = roundIndex + 1;
	for (const { rounds, teams } of Object.values(ties)) {
		if (rounds.includes(round)) {
			// From getTeamsByRound, teams is guaranteed to be a continuous section of roundTeams, so we can just figure out the correct order for them and then replace them in roundTeam
			const start = roundTeams.findIndex((t) => teams.includes(t));
			const newOrder = getTiebreakOrder(
				teams,
				firstRoundOrderAfterLottery,
				roundIndex,
			);
			roundTeams.splice(start, teams.length, ...newOrder);
		}
	}
};

const numberRoundPicks = (
	ctx: GenOrderContext,
	roundTeams: OrderTeam[],
	roundIndex: number,
) => {
	let pick = 1;
	for (const t of roundTeams) {
		const dp = ctx.draftPicksIndexed[t.tid]?.[roundIndex + 1];

		if (dp !== undefined) {
			dp.pick = pick;
			pick += 1;
		}
	}
};

const assignLaterRoundPicks = (
	ctx: GenOrderContext,
	teamsByRound: OrderTeam[][],
	ties: TeamsByRoundResult["ties"],
	firstRoundOrderAfterLottery: OrderTeam[],
) => {
	for (let roundIndex = 1; roundIndex < teamsByRound.length; roundIndex++) {
		const roundTeams = teamsByRound[roundIndex]!;

		// Skip random drafts because this code assumes teams appear in the same order every round, which is not true there!
		if (ctx.draftType !== "random") {
			applyRoundTiebreakers(
				roundTeams,
				ties,
				roundIndex,
				firstRoundOrderAfterLottery,
			);
		}

		numberRoundPicks(ctx, roundTeams, roundIndex);
	}
};

const assignFirstRoundPicks = async (
	ctx: GenOrderContext,
	lottery: LotteryOutcome,
) => {
	const order: OrderTeam[] = [];

	const nextPick = assignLotteryWinnerPicks(ctx, lottery.firstN, order);

	if (!ctx.mock && ctx.draftType === "cola") {
		await updateColaAfterLottery(order.map((t) => t.tid));
	}

	assignRemainingFirstRoundPicks(ctx, lottery, nextPick, order);

	return order;
};

const saveLotteryResult = async (ctx: GenOrderContext, chances: number[]) => {
	const { draftType } = ctx;
	if (!draftHasLottery(draftType)) {
		return undefined;
	}

	const draftLotteryResult = buildDraftLotteryResult(ctx, draftType, chances);

	if (!ctx.mock) {
		await idb.cache.draftLotteryResults.put(draftLotteryResult);
		await setGameAttributes({
			riggedLottery: undefined,
		});
	}

	return draftLotteryResult;
};

const saveDraftPicks = async (draftPicks: DraftPick[]) => {
	for (const dp of draftPicks) {
		await idb.cache.draftPicks.put(dp);
	}

	await setGameAttributes({
		numDraftPicksCurrent: draftPicks.length,
	});
};

const runLotteryOrSkip = (
	ctx: GenOrderContext,
	teamsByRound: OrderTeam[][],
): Promise<LotteryOutcome> | LotteryOutcome => {
	const { draftType } = ctx;
	if (draftHasLottery(draftType)) {
		return runDraftLottery(ctx, draftType);
	}

	reorderRoundsWithoutLottery(draftType, teamsByRound);
	return { firstN: [], numLotteryTeams: 0, chances: [] };
};

// Draft lottery, then the picks of the first round
const orderFirstRound = async (
	ctx: GenOrderContext,
	teamsByRound: OrderTeam[][],
) => {
	const lottery = await runLotteryOrSkip(ctx, teamsByRound);
	const firstRoundOrderAfterLottery = await assignFirstRoundPicks(ctx, lottery);
	return { firstRoundOrderAfterLottery, chances: lottery.chances };
};

const prepareGenOrder = async (
	mock: boolean,
	conditions: Conditions | undefined,
	draftType: DraftType,
) => {
	const riggedLottery = g.get("godMode") ? g.get("riggedLottery") : undefined;
	const draftPicks = await genOrderGetPicks(mock);
	const draftPicksIndexed = indexPicksByOriginalTeam(draftPicks);

	const { teamsByRound, ties } = await getTeamsByRound(
		draftType,
		draftPicksIndexed,
	);
	const ctx: GenOrderContext = {
		mock,
		conditions,
		draftPicks,
		draftPicksIndexed,
		firstRoundTeams: teamsByRound[0] ?? [],
		riggedLottery,
		draftType,
	};

	return { ctx, teamsByRound, ties };
};

const assignAllPicks = async (
	mock: boolean,
	conditions: Conditions | undefined,
	draftTypeOverride: DraftType | undefined,
) => {
	const draftType = draftTypeOverride ?? g.get("draftType");
	const { ctx, teamsByRound, ties } = await prepareGenOrder(
		mock,
		conditions,
		draftType,
	);
	const { firstRoundOrderAfterLottery, chances } = await orderFirstRound(
		ctx,
		teamsByRound,
	);
	const draftLotteryResult = await saveLotteryResult(ctx, chances);
	assignLaterRoundPicks(ctx, teamsByRound, ties, firstRoundOrderAfterLottery);
	return { ctx, draftLotteryResult };
};

/**
 * Sets draft order and save it to the draftPicks object store.
 *
 * If mock is true, then nothing is actually saved to the database and no notifications are sent
 */
const genOrder = async (
	mock: boolean,
	conditions?: Conditions,
	draftTypeOverride?: DraftType,
): Promise<GenOrderResult<true>> => {
	// Sometimes picks just fail to generate or get lost. For example, if numSeasonsFutureDraftPicks is 0.
	await genPicks();

	const { ctx, draftLotteryResult } = await assignAllPicks(
		mock,
		conditions,
		draftTypeOverride,
	);

	if (!mock) {
		await saveDraftPicks(ctx.draftPicks);
	}

	return { draftLotteryResult, draftPicks: ctx.draftPicks };
};

export default genOrder;
