import { clamp } from "@fne/kernel";
import g from "../../../util/g.ts";
import type { DraftPick } from "../../../../common/types/draft.ts";
import { getRoundOrderRule } from "../../draft/genOrder.ts";
import { getRookieSalaryByPickNumber } from "../../draft/getRookieSalary.ts";
import { getNumPicksPerRound } from "../../trade/getPickValues.ts";
import { getContractValue } from "./contractValue.ts";
import { getCurrentPickProbs, getPickProbs, shiftProbs } from "./pickProbs.ts";
import { tradeValueToValue, valueToTradeValue, zscore } from "./tradeValue.ts";
import type {
	PickNumber,
	ProjectedPickNumber,
	ValueChangeCache,
} from "./types.ts";

// Value of the player we expect to be available at a pick, where pick is the overall pick number, not relative to the start of the round
const getPickValue = (
	cache: ValueChangeCache,
	season: number,
	pick: number,
) => {
	const value =
		cache.estValues[season]?.[pick - 1] ??
		cache.estValues.default[pick - 1] ??
		cache.estValues.default.at(-1) ??
		FALLBACK_PICK_VALUE;
	return zscore(value);
};

// Since rookies can be cut after the draft, value of a draft pick can't be negative
const MIN_PICK_VALUE = 0.1;

const FALLBACK_PICK_VALUE = 20;

// tradeValue rather than value because any averaging over possible picks needs to happen after applying EXPONENT, since that's what actually gets added up to evaluate a trade. Like a 10% chance at a superstar is worth a lot more than a player who is 10% as good as a superstar.
const getPickTradeValue = (
	cache: ValueChangeCache,
	season: number,
	pick: number,
) => {
	return valueToTradeValue(
		Math.max(MIN_PICK_VALUE, getPickValue(cache, season, pick)),
	);
};

// We know where this pick is, or it's some weird draft where the normal rules don't apply
const estimateKnownPick = (
	cache: ValueChangeCache,
	pickNumber: PickNumber,
	season: number,
	numPicksBeforeRound: number,
) => {
	const estPick =
		numPicksBeforeRound +
		(pickNumber.type === "known"
			? pickNumber.pick
			: clamp(
					Math.round(
						pickNumber.slot + pickNumber.bias + pickNumber.userTradeShift,
					),
					1,
					getNumPicksPerRound(),
				));
	const value = Math.max(MIN_PICK_VALUE, getPickValue(cache, season, estPick));
	return { estPick, value };
};

type ProjectedPickInputs = {
	cache: ValueChangeCache;
	dp: DraftPick;
	pickNumber: ProjectedPickNumber;
	season: number;
	numPicksBeforeRound: number;
	currentPickProbs: number[] | undefined;
};

// Average the value of every pick this one could turn out to be, weighted by probability
const averageOverPicks = (
	{ cache, season, numPicksBeforeRound }: ProjectedPickInputs,
	pickProbs: number[],
) => {
	let tradeValue = 0;
	let pick = 0;
	for (const [i, prob] of pickProbs.entries()) {
		if (prob > 0) {
			tradeValue +=
				prob * getPickTradeValue(cache, season, numPicksBeforeRound + i + 1);
			pick += prob * (i + 1);
		}
	}

	return {
		estPick: numPicksBeforeRound + Math.round(pick),
		value: tradeValueToValue(tradeValue),
	};
};

// We don't know where this pick will be, so consider all the possibilities
const estimateProjectedPick = async (inputs: ProjectedPickInputs) => {
	const { cache, dp, pickNumber, currentPickProbs } = inputs;

	// userTradeShift is there because the user has a lot of control over where its picks wind up, and knows more than the AI about how good teams will be. Neither of those matter when the draft order is random.
	const userTradeShift =
		getRoundOrderRule(g.get("draftType"), dp.round) === "random"
			? 0
			: pickNumber.userTradeShift;

	const pickProbs = shiftProbs(
		currentPickProbs ?? (await getPickProbs(cache, dp, pickNumber)),
		userTradeShift,
	);
	return averageOverPicks(inputs, pickProbs);
};

export const getRookieContractValue = (
	cache: ValueChangeCache,
	season: number,
	estPick: number,
	rookieSalaries: number[],
) => {
	const contractValue = getContractValue(
		{
			amount: getRookieSalaryByPickNumber(estPick, rookieSalaries),
			exp: season + 2,
		},
		getPickValue(cache, season, estPick),
	);
	return Math.max(0, contractValue);
};

export const estimatePick = async (
	cache: ValueChangeCache,
	dp: DraftPick,
	pickNumber: PickNumber,
	season: number,
) => {
	const numPicksBeforeRound = getNumPicksPerRound() * (dp.round - 1);
	const currentPickProbs = await getCurrentPickProbs(cache, dp, pickNumber);

	if (pickNumber.type === "known" || typeof dp.season !== "number") {
		return estimateKnownPick(cache, pickNumber, season, numPicksBeforeRound);
	}

	const projected = { cache, dp, pickNumber, season, numPicksBeforeRound };
	return estimateProjectedPick({ ...projected, currentPickProbs });
};
