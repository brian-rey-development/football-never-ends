import { clamp } from "@fne/kernel";
import { PHASE } from "../../../../common/constants.ts";
import g from "../../../util/g.ts";
import type { DraftPick } from "../../../../common/types/draft.ts";
import genOrder, {
	getNumToPick,
	getRoundOrderRule,
	NotEnoughTeamsError,
} from "../../draft/genOrder.ts";
import {
	getDraftLotteryProbsCached,
	getFirstRoundSlotProbsCached,
	getSlotPickProbsCached,
} from "../pickProbsCache.ts";
import type {
	PickEstimates,
	PickNumber,
	ProjectedPickNumber,
	ValueChangeCache,
} from "./types.ts";

// Number of teams in the order going into the draft
const getNumSlots = (cache: ValueChangeCache) => {
	return cache.wps.filter((row) => !row.projectedTeam.noDraftPick).length;
};

// If something is wrong with the lottery probabilities, there is no row, and the simulated lottery result from genOrder is used
const getLotteryRowProbs = (
	rowProbs: (number | undefined)[] | undefined,
	numPicks: number,
) => {
	const probs = new Array<number>(numPicks).fill(0);
	let sum = 0;
	for (let pick = 0; pick < numPicks; pick++) {
		const prob = rowProbs?.[pick] ?? 0;
		probs[pick] = prob;
		sum += prob;
	}
	return Math.abs(sum - 1) < 0.01 ? probs : undefined;
};

type LotteryResult = NonNullable<
	Awaited<ReturnType<typeof genOrder>>["draftLotteryResult"]
>;

const addLotteryPickProbs = async (
	pickProbs: Map<number, number[]>,
	lottery: LotteryResult,
	numPicks: number,
) => {
	const numToPick = getNumToPick(lottery.draftType, lottery.result.length);
	const lotteryProbs = await getDraftLotteryProbsCached(lottery, numToPick);

	for (const [i, row] of lottery.result.entries()) {
		const probs = getLotteryRowProbs(lotteryProbs?.[i], numPicks);
		if (probs) {
			pickProbs.set(row.dpid, probs);
		}
	}
};

// Everybody not in the lottery
const addFixedPickProbs = (
	pickProbs: Map<number, number[]>,
	firstRoundPicks: DraftPick[],
	numPicks: number,
) => {
	for (const dp of firstRoundPicks) {
		if (!pickProbs.has(dp.dpid) && dp.pick > 0 && dp.pick <= numPicks) {
			const probs = new Array<number>(numPicks).fill(0);
			probs[dp.pick - 1] = 1;
			pickProbs.set(dp.dpid, probs);
		}
	}
};

// For a random draft, the order from genOrder is just one of many possibilities
const genCurrentOrder = async () => {
	if (getRoundOrderRule(g.get("draftType"), 1) === "random") {
		return;
	}

	try {
		return await genOrder(true);
	} catch (error) {
		if (error instanceof NotEnoughTeamsError) {
			return;
		}

		throw error;
	}
};

// After the regular season is over, we don't need to project where teams will be going into the draft, we can just look. This returns the probability of each pick in the first round, for each first round pick in this season's draft. Keys are dpid, and arrays are 0 indexed (so index 0 is the 1st pick).
const getCurrentFirstRoundPickProbs = async () => {
	const result = await genCurrentOrder();
	if (!result) {
		return;
	}
	const { draftLotteryResult, draftPicks } = result;

	const firstRoundPicks = draftPicks.filter((dp) => dp.round === 1);
	const numPicks = firstRoundPicks.length;
	const pickProbs = new Map<number, number[]>();

	if (draftLotteryResult) {
		await addLotteryPickProbs(pickProbs, draftLotteryResult, numPicks);
	}

	addFixedPickProbs(pickProbs, firstRoundPicks, numPicks);
	return pickProbs;
};

const getSimulatedSlotProbs = (
	pickEstimates: PickEstimates,
	quick: boolean,
) => {
	pickEstimates.firstRoundSlotProbs ??= getFirstRoundSlotProbsCached(
		pickEstimates.wps.map((row) => row.projectedTeam),
		quick,
		pickEstimates.season,
	);

	return pickEstimates.firstRoundSlotProbs;
};

// Add prob to the position index, which does not need to be an integer. If it's between two positions, split it between them
const addShifted = (shifted: number[], index: number, prob: number) => {
	const maxIndex = shifted.length - 1;
	const indexBelow = Math.floor(index);
	const fractionAbove = index - indexBelow;
	shifted[clamp(indexBelow, 0, maxIndex)]! += prob * (1 - fractionAbove);
	shifted[clamp(indexBelow + 1, 0, maxIndex)]! += prob * fractionAbove;
};

// Move everything in probs by some number of positions, which does not need to be an integer. Anything that would go past either end of the array stays at that end.
export const shiftProbs = (probs: number[], shift: number) => {
	if (shift === 0) {
		return probs;
	}

	const shifted = new Array<number>(probs.length).fill(0);
	for (let i = 0; i < probs.length; i++) {
		const prob = probs[i]!;
		if (prob > 0) {
			addShifted(shifted, i + shift, prob);
		}
	}

	return shifted;
};

// After the first round the differences between picks are small, so it's not worth worrying about uncertainty
const getRoundOneSlotProbs = async (
	cache: ValueChangeCache,
	dp: DraftPick,
	pickNumber: ProjectedPickNumber,
) => {
	const pickEstimates = pickNumber.futureDraft ? cache.future : cache;
	const probsByTid = await getSimulatedSlotProbs(pickEstimates, cache.quick);
	return probsByTid.get(dp.originalTid);
};

// Probability of a team being in each slot in the order of teams going into the draft, where index 0 is the worst team
const getSlotProbs = async (
	cache: ValueChangeCache,
	dp: DraftPick,
	pickNumber: ProjectedPickNumber,
) => {
	const slotProbs =
		dp.round === 1
			? await getRoundOneSlotProbs(cache, dp, pickNumber)
			: undefined;

	if (slotProbs) {
		// If this trade changes where we project the team to be, shift everything by that amount
		return shiftProbs(slotProbs, pickNumber.bias + pickNumber.tradeShift);
	}

	// No uncertainty, team is just in its projected slot. -1 is to convert to 0 indexed, like slotProbs
	const certainProbs = new Array<number>(getNumSlots(cache)).fill(0);
	certainProbs[0] = 1;
	return shiftProbs(certainProbs, pickNumber.bias + (pickNumber.slot - 1));
};

// Index loops rather than Iterator.zip and entries(), because this runs many times for every trade evaluation, and those are much slower here
const mixSlotPickProbs = (slotProbs: number[], slotPickProbs: number[][]) => {
	if (slotProbs.length !== slotPickProbs.length) {
		throw new Error("slotProbs and slotPickProbs have different lengths");
	}

	const pickProbs = new Array<number>(slotProbs.length).fill(0);
	for (let slot = 0; slot < slotProbs.length; slot++) {
		const slotProb = slotProbs[slot]!;
		if (slotProb > 0) {
			const probs = slotPickProbs[slot]!;
			for (let i = 0; i < probs.length; i++) {
				pickProbs[i]! += slotProb * probs[i]!;
			}
		}
	}

	return pickProbs;
};

// Probability of getting each pick in a round, where index 0 is the first pick in the round
export const getPickProbs = async (
	cache: ValueChangeCache,
	dp: DraftPick,
	pickNumber: ProjectedPickNumber,
) => {
	const slotProbs = await getSlotProbs(cache, dp, pickNumber);

	// Because of the draft lottery or other draft types where the worst team doesn't necessarily pick first, a team's pick is not always the same as its slot
	const pickEstimates = pickNumber.futureDraft ? cache.future : cache;
	const slotPickProbs = await getSlotPickProbsCached(
		dp.round,
		slotProbs.length,
		pickEstimates.season,
	);
	return mixSlotPickProbs(slotProbs, slotPickProbs);
};

const isCurrentFirstRoundPick = (dp: DraftPick, pickNumber: PickNumber) =>
	pickNumber.type === "projected" &&
	dp.season === g.get("season") &&
	dp.round === 1 &&
	g.get("phase") >= PHASE.PLAYOFFS;

// After the regular season is over, we don't need to project the order of teams going into this season's draft
export const getCurrentPickProbs = async (
	cache: ValueChangeCache,
	dp: DraftPick,
	pickNumber: PickNumber,
) => {
	if (!isCurrentFirstRoundPick(dp, pickNumber)) {
		return;
	}

	cache.currentFirstRoundPickProbs ??= getCurrentFirstRoundPickProbs();
	try {
		return (await cache.currentFirstRoundPickProbs)?.get(dp.dpid);
	} catch (error) {
		// Don't keep a rejected promise in the cache, so the next call tries again
		cache.currentFirstRoundPickProbs = undefined;
		throw error;
	}
};
