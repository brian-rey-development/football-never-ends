import type { PlayerRatings } from "../types.ts";
import { GRID_TOP, type ErrorSource } from "./noise.ts";
import type { SdContext } from "./types.ts";

type PotFactors = { fallback: number; byPosition: Record<string, number> };

const factors = (
	fallback: number,
	byPosition: Record<string, number>,
): PotFactors => ({ fallback, byPosition });

// How much of a rating's error variance the ovr of a position reads, which is how much ovr moves per rating point, squared and summed over the ratings that feed it with each rating's precision multiplier divided out, averaged over generated draft prospects of the position. How much ovr moves per rating point differs a lot between positions, a kicker's moving much more than a lineman's in football and a goalie's more than a center's in hockey, so each position has its own, with an average for the ones that are not listed (basketball has one for all). A player's own position takes its error variance from his own ovr (see getPotVariance), and these say how much more or less than that one the potential of another position has. potFactorTests.ts measures them again.
export const POT_VARIANCE_PER_RATING_VARIANCE: PotFactors = factors(0.29, {
	CB: 0.45,
	DL: 0.17,
	K: 0.55,
	LB: 0.21,
	OL: 0.18,
	P: 0.65,
	QB: 0.4,
	RB: 0.26,
	S: 0.35,
	TE: 0.22,
	WR: 0.5,
});

export const getPotFactor = (pos: string) =>
	POT_VARIANCE_PER_RATING_VARIANCE.byPosition[pos] ??
	POT_VARIANCE_PER_RATING_VARIANCE.fallback;

// What two position potentials of a player share, as the amplitude of the common error. It is the square root of the mean correlation between two positions' ovr errors, since each position's error is that share of one common error plus the rest of its own, so two positions are correlated by its square. Basketball has no positions, so its one error is all shared.
export const POT_SHARED_AMPLITUDE = 0.43;

const SHARED_KEY = "pot";

// Potential is read with the error variance that the player's own ovr has from the noise of his ratings, because it is ovr as it will be and how much ovr moves per rating point depends on where the ratings are (a veteran's potential is his ovr, and a kicker at 50 is on a steeper part of the formula than one at 70). Capped at what the error grid has.
export const getPotVariance = (ovrNoiseVariance: number) =>
	Math.min(GRID_TOP, ovrNoiseVariance);
const normalCdf = (x: number) => {
	const t = 1 / (1 + 0.2316419 * Math.abs(x));
	const tail =
		0.3989423 *
		Math.exp((-x * x) / 2) *
		t *
		(0.3193815 +
			t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
	return x >= 0 ? 1 - tail : tail;
};

// Potential is never shown below ovr, so for a player whose estimated potential sits at or near his estimated ovr, the larger of the two errors decides where it lands. That error is the ovr one, which is larger than the potential one, and it also lifts the estimate on average, so an interval around the estimate has to reach as far as the ovr's. The share of the way it does shrinks as the estimated potential climbs above the estimated ovr, since the floor then binds less and less.
export const getPotSdAboveFloor = (
	potSd: number,
	ovrSd: number,
	estimatedGap: number,
) => {
	if (ovrSd <= potSd) {
		return potSd;
	}
	const bound = normalCdf(-estimatedGap / ovrSd);
	return Math.sqrt(potSd ** 2 + bound * (ovrSd ** 2 - potSd ** 2));
};

export type PotErrors = {
	own: number;
	at: (pos: string) => number;
};

const NO_ERRORS: PotErrors = { own: 0, at: () => 0 };

// Potential has error streams of its own, with the nesting between teams that ratings have, one per position and all sharing part of one common error. Shifting the true potential by the ovr error instead would let anyone who knows one team's ovr and another's pot subtract the two and read the true gap between them, and one error for every position would make two position potentials differ by exactly the true difference.
export const createPotErrors = (
	row: PlayerRatings,
	context: SdContext,
	errors: ErrorSource,
	ovrNoiseVariance: number,
): PotErrors => {
	if (!context.potVisible) {
		return NO_ERRORS;
	}
	const variance = getPotVariance(ovrNoiseVariance);
	const draw = (key: string) => errors(key, variance);
	const common = draw(SHARED_KEY);
	const ownFactor = getPotFactor(row.pos);
	const at = (pos: string) => {
		const scale = Math.sqrt(getPotFactor(pos) / ownFactor);
		const ownShare = Math.sqrt(1 - POT_SHARED_AMPLITUDE ** 2);
		return (
			scale *
			(POT_SHARED_AMPLITUDE * common + ownShare * draw(`${SHARED_KEY}:${pos}`))
		);
	};
	return { own: at(row.pos), at };
};
