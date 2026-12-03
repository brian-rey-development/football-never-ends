import { PHASE } from "../../../../common/constants.ts";
import type { Asset } from "./types.ts";

const REBUILDING_AGE_FACTORS: Record<number, number> = {
	20: 1.05,
	21: 1.0375,
	22: 1.025,
	23: 1.0125,
	27: 0.975,
	28: 0.95,
};
const CONTENDING_AGE_FACTORS: Record<number, number> = {
	20: 0.825,
	21: 0.85,
	22: 0.875,
	23: 0.925,
	24: 0.95,
};

// Value young/cheap players and draft picks more. Penalize expensive/old players
const getRebuildingFactor = (age: number, futurePick: boolean) => {
	if (futurePick) {
		return 1.1;
	}
	if (age <= 19) {
		return 1.075;
	}
	return age >= 29 ? 0.9 : (REBUILDING_AGE_FACTORS[age] ?? 1);
};

// Much of the value for these players comes from potential, which we don't really care about
const getContendingFactor = (age: number, futurePick: boolean) => {
	if (futurePick) {
		return 0.825;
	}
	return age <= 19 ? 0.8 : (CONTENDING_AGE_FACTORS[age] ?? 1);
};

// A pick of the current season stops being a future pick once the playoffs end, because its place in the draft is then known
export const isFutureDraft = (
	draftYear: number | string,
	season: number,
	phase: number,
) => season !== draftYear || phase <= PHASE.PLAYOFFS;

// A win-now GM exaggerates the discounts of a contending team and softens the premiums of a rebuilding one. At weight 1 the table value comes back untouched, so a centered GM computes what the code always computed.
export const getStrategyFactor = (
	strategy: string,
	asset: Pick<Asset, "age">,
	futurePick: boolean,
	weight: number,
) => {
	if (strategy === "rebuilding") {
		const factor = getRebuildingFactor(asset.age, futurePick);
		return weight === 1 ? factor : factor ** (1 / weight);
	}
	if (strategy === "contending") {
		const factor = getContendingFactor(asset.age, futurePick);
		return weight === 1 ? factor : factor ** weight;
	}
	return 1;
};

export const getContractsFactor = (strategy: string, scale: number) => {
	const base = strategy === "rebuilding" ? 2 : 0.5;
	return scale === 1 ? base : base * scale;
};
