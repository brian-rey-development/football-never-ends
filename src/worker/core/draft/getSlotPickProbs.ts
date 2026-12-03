import type { DraftLotteryResult } from "../../../common/types/draft.ts";
import type { DraftType } from "../../../common/types/gameAttributes.ts";
import { range } from "../../../common/utils.ts";
import { getDraftLotteryProbs } from "./draftLottery.ts";
import {
	draftHasLottery,
	getLotteryChances,
	getRoundOrderRule,
	NotEnoughTeamsError,
} from "./genOrder.ts";

const makeGenericTeams = (numTeams: number) =>
	range(numTeams).map((i) => ({ tid: -1 - i }));

// This is for hypothetical future drafts where we don't know which team will be in which slot, so this ignores anything that depends on the specific teams, like dividing chances over tied teams
const getGenericLotteryChances = async (
	draftType: DraftType,
	numTeams: number,
	season: number,
) => {
	// For cola, chances depend entirely on which teams are in the lottery, so there is nothing generic we can say
	if (!draftHasLottery(draftType) || draftType === "cola") {
		return;
	}

	try {
		const lotteryChances = await getLotteryChances({
			draftType,
			firstRoundTeams: makeGenericTeams(numTeams),
			draftPicksIndexed: [],
			season,
		});
		return { draftType, ...lotteryChances };
	} catch (error) {
		if (error instanceof NotEnoughTeamsError) {
			return;
		}

		throw error;
	}
};

type GenericLottery = NonNullable<
	Awaited<ReturnType<typeof getGenericLotteryChances>>
>;

const toGenericResultRow = (chances: number, i: number) => ({
	tid: -1 - i,
	originalTid: -1 - i,
	chances,
	pick: undefined,
	dpid: -1 - i,
});

const getLotteryRoundProbs = (lottery: GenericLottery, season: number) => {
	const draftLotteryResult = {
		season,
		draftType: lottery.draftType,
		result: lottery.chances.map(toGenericResultRow),
	} as DraftLotteryResult<false>;

	return getDraftLotteryProbs(
		draftLotteryResult,
		lottery.draftType,
		lottery.numToPick,
	).probs;
};

const fillLotterySlotProbs = (
	probs: number[][],
	numTeams: number,
	numLotteryTeams: number,
	lotteryProbs: (number | undefined)[][] | undefined,
) => {
	for (let slot = 0; slot < numTeams; slot++) {
		if (slot >= numLotteryTeams) {
			probs[slot]![slot] = 1;
		} else if (lotteryProbs) {
			for (let pick = 0; pick < numLotteryTeams; pick++) {
				probs[slot]![pick] = lotteryProbs[slot]?.[pick] ?? 0;
			}
		} else {
			probs[slot]![slot] = 1;
		}
	}
};

const fillRandomProbs = (probs: number[][]) => {
	for (const row of probs) {
		row.fill(1 / probs.length);
	}
};

const fillReverseProbs = (probs: number[][]) => {
	for (let slot = 0; slot < probs.length; slot++) {
		probs[slot]![probs.length - 1 - slot] = 1;
	}
};

const fillSlotProbsByRule = async (
	probs: number[][],
	roundOrderRule: ReturnType<typeof getRoundOrderRule>,
	draftType: DraftType,
	season: number,
) => {
	const numTeams = probs.length;
	if (roundOrderRule === "random") {
		return fillRandomProbs(probs);
	}
	if (roundOrderRule === "reverse") {
		return fillReverseProbs(probs);
	}
	if (roundOrderRule === "same") {
		return fillLotterySlotProbs(probs, numTeams, 0, undefined);
	}

	const lottery = await getGenericLotteryChances(draftType, numTeams, season);
	const numLotteryTeams = lottery?.numLotteryTeams ?? 0;
	const lotteryProbs =
		lottery && roundOrderRule === "lottery"
			? getLotteryRoundProbs(lottery, season)
			: undefined;

	fillLotterySlotProbs(probs, numTeams, numLotteryTeams, lotteryProbs);
};

type SlotPickParams = {
	draftType: DraftType;
	round: number;
	numTeams: number;

	// The season the draft is in, which determines which playoff settings are used, like getFirstRoundSlotProbs
	season: number;
};

/**
 * For each slot in the order of teams going into the draft (0 is the team with the worst record, see getTeamsByRound), what is the probability of getting each pick in a round?
 *
 * Returns an array indexed like probs[slot][pick], where both are 0 indexed and pick is relative to the start of the round.
 *
 * How is this different than getDraftLotteryProbs?
 * - getDraftLotteryProbs is for a specific draft lottery where we know which teams are in it, so it accounts for things that depend on those teams (chances divided over tied teams, cola). This is for a hypothetical future draft where all we know is the draft type, so it only uses the default chances for each slot.
 * - getDraftLotteryProbs only covers the lottery teams in the first round of a draft type with a lottery. This covers all teams, in any round, for any draft type.
 *
 * For the lottery teams in the first round, this calls getDraftLotteryProbs to do the actual math.
 */
export const getSlotPickProbs = async ({
	draftType,
	round,
	numTeams,
	season,
}: SlotPickParams) => {
	const probs = range(numTeams).map(() => new Array<number>(numTeams).fill(0));
	const roundOrderRule = getRoundOrderRule(draftType, round);

	await fillSlotProbsByRule(probs, roundOrderRule, draftType, season);

	return probs;
};
