import { clamp } from "@fne/kernel";
import { PHASE } from "../../../../common/constants.ts";
import g from "../../../util/g.ts";
import type { DraftPick } from "../../../../common/types/draft.ts";
import { getNumPicksPerRound } from "../../trade/getPickValues.ts";
import { getRoundOrderRule } from "../../draft/genOrder.ts";
import { getModifiedPickRank } from "./pickRank.ts";
import type {
	PickContext,
	PickNumber,
	ProjectedPickNumber,
	ValueChangeCache,
} from "./types.ts";

// Never let this improve the future projection of user's picks
const getRegressionSeasons = (season: number, tradeWithUser: boolean) => {
	let seasons = clamp(season - g.get("season"), 0, 5);
	if (tradeWithUser && seasons > 0) {
		// When trading with the user, expect things to change rapidly
		seasons = clamp(seasons + 1, 0, 5);
	}

	if (seasons === 0 && g.get("phase") < PHASE.PLAYOFFS) {
		// Would be better to base on fraction of season completed, but oh well
		seasons += 0.5;
	}

	return seasons;
};

type RegressionInputs = {
	slot: number;
	seasons: number;
	usersPick: boolean;
	reverse: boolean;
	numPicksPerRound: number;
};

// For future draft picks, add some uncertainty. regressionTarget is a pick, so do the regression on the pick this slot gets. They're only different if the best team picks first
const regressPick = (inputs: RegressionInputs) => {
	const { slot, seasons, usersPick, reverse, numPicksPerRound } = inputs;
	const regressionTarget = (usersPick ? 0.75 : 0.25) * numPicksPerRound;
	const projectedPick = reverse ? numPicksPerRound + 1 - slot : slot;

	// Weighted average of projectedPick and regressionTarget. No rounding, because rounding can result in a better team having a more valuable pick
	const regressedPick =
		(projectedPick * (5 - seasons)) / 5 + (regressionTarget * seasons) / 5;

	// Convert back to a slot, since bias is applied to the slot
	const regressedSlot = reverse
		? numPicksPerRound + 1 - regressedPick
		: regressedPick;

	return { regressedPick, regressedSlot };
};

const applyUserTradeShift = (
	regressedPick: number,
	usersPick: boolean,
	numPicksPerRound: number,
) => {
	if (usersPick) {
		// Penalty for user draft picks
		const difficultyFactor = 1 + 1.5 * g.get("difficulty");
		return clamp(
			(regressedPick + numPicksPerRound / 3.5) * difficultyFactor,
			1,
			numPicksPerRound,
		);
	}

	// Bonus for AI draft picks
	return clamp(regressedPick - numPicksPerRound / 3.5, 1, numPicksPerRound);
};

// Used to know when to overvalue own pick
const isTradeWithUser = (context: PickContext) =>
	context.tradingPartnerTid === g.get("userTid");

// if trading with the user, make sure the AI pick is accurately judged
// based on what players are outgoing in the trade
// and just use the cached estimated pick if no players are being exchanged
const shouldReestimateSlot = (dp: DraftPick, context: PickContext) =>
	context.tid !== g.get("userTid") &&
	dp.originalTid === context.tid &&
	isTradeWithUser(context) &&
	context.pidsAdd.length + context.pidsRemove.length > 0;

type ProjectionInputs = {
	dp: DraftPick;
	season: number;
	slot: number;
	tradeShift: number;
	futureDraft: boolean;
	tradeWithUser: boolean;
	numPicksPerRound: number;
};

const getUserTradeShift = (
	regressedPick: number,
	regression: RegressionInputs,
	tradeWithUser: boolean,
) => {
	if (!tradeWithUser || regression.seasons <= 0) {
		return 0;
	}
	const { usersPick, numPicksPerRound } = regression;
	return (
		applyUserTradeShift(regressedPick, usersPick, numPicksPerRound) -
		regressedPick
	);
};

// usersPick uses tid rather than originalTid, because it's about what the user can control
const projectPickNumber = (inputs: ProjectionInputs): ProjectedPickNumber => {
	const { dp, slot, tradeWithUser } = inputs;
	const regression: RegressionInputs = {
		slot,
		usersPick: dp.tid === g.get("userTid"),
		seasons: getRegressionSeasons(inputs.season, tradeWithUser),
		reverse: getRoundOrderRule(g.get("draftType"), dp.round) === "reverse",
		numPicksPerRound: inputs.numPicksPerRound,
	};
	const { regressedPick, regressedSlot } = regressPick(regression);

	return {
		type: "projected",
		futureDraft: inputs.futureDraft,
		slot,
		tradeShift: inputs.tradeShift,
		bias: regressedSlot - slot,
		userTradeShift: getUserTradeShift(regressedPick, regression, tradeWithUser),
	};
};

const getPickSlot = async (
	cache: ValueChangeCache,
	dp: DraftPick,
	futureDraft: boolean,
	context: PickContext,
) => {
	const cachedSlot = (futureDraft ? cache.future : cache).estPicks[
		dp.originalTid
	];
	const reestimated = shouldReestimateSlot(dp, context)
		? await getModifiedPickRank(cache, futureDraft, context)
		: cachedSlot;
	const slot = reestimated ?? getNumPicksPerRound() / 2;
	return { slot, tradeShift: cachedSlot !== undefined ? slot - cachedSlot : 0 };
};

// All numbers returned here are relative to the start of a round
export const getPickNumber = async (
	cache: ValueChangeCache,
	dp: DraftPick,
	season: number,
	context: PickContext,
): Promise<PickNumber> => {
	if (dp.pick > 0) {
		return { type: "known", pick: dp.pick };
	}
	const futureDraft = season > g.get("season");
	const slotInfo = await getPickSlot(cache, dp, futureDraft, context);
	return projectPickNumber({
		...slotInfo,
		dp,
		season,
		futureDraft,
		tradeWithUser: isTradeWithUser(context),
		numPicksPerRound: getNumPicksPerRound(),
	});
};
