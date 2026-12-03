import {
	PASS_STATE_BUCKETS,
	PASS_STATE_DEFICITS,
	deficitOf,
} from "@fne/football/sim";
import type { StateAttempt } from "./passStateLikelihoods.ts";
import { fitStates, type StateFit, type Strength } from "./passStateModel.ts";

const FREE: Strength = {
	air: 0,
	airScale: 0,
	completion: 0,
	interception: 0,
	yac: 0,
};
const MIN_ATTEMPTS = 100;
const Z_FLAG = 2;

export type SeasonZ = { state: number; name: string; z: number };

const comparisons = (state: number, a: StateFit, b: StateFit) => [
	{
		state,
		name: "air shift",
		z: (a.airShift - b.airShift) / Math.hypot(a.airShiftSe, b.airShiftSe),
	},
	{
		state,
		name: "completion",
		z:
			(a.completionShift - b.completionShift) /
			Math.hypot(a.completionShiftSe, b.completionShiftSe),
	},
	{
		state,
		name: "interception",
		z:
			(Math.log(a.interceptionMultiplier) -
				Math.log(b.interceptionMultiplier)) /
			Math.hypot(a.interceptionLogSe, b.interceptionLogSe),
	},
];

// For each season, the cells fitted with no pull on the other seasons against the same cells fitted on that season alone, as the difference over the standard errors of the two. A state effect that is a property of the NFL and not of one season has these spread like a standard normal, 5% beyond 1.96.
export const heldOutSeasonZ = (
	attempts: readonly StateAttempt[],
	seasons: readonly number[],
): SeasonZ[] =>
	seasons.flatMap((held) => {
		const train = fitStates(
			attempts.filter((a) => a.season !== held),
			FREE,
		);
		const test = fitStates(
			attempts.filter((a) => a.season === held),
			FREE,
		);
		return test.flatMap((cell, state) =>
			cell.n < MIN_ATTEMPTS || train[state]!.n < MIN_ATTEMPTS
				? []
				: comparisons(state, train[state]!, cell),
		);
	});

export const shareBeyond = (zs: readonly SeasonZ[], limit = Z_FLAG) =>
	zs.filter((z) => Math.abs(z.z) > limit).length / zs.length;

// The passes of the first half with their deficit kept as a cell of its own, laid out the way the end of the game's cells are, so that the same hierarchy pools them
export const halfWithDeficitCells = (
	attempts: readonly StateAttempt[],
): StateAttempt[] =>
	attempts
		.filter((a) => a.state < PASS_STATE_BUCKETS)
		.map((a) => ({
			...a,
			state:
				PASS_STATE_BUCKETS +
				a.state * PASS_STATE_DEFICITS +
				deficitOf(a.scoreDiff),
		}));

export const halfPooled = (attempts: readonly StateAttempt[]) =>
	attempts.filter((a) => a.state < PASS_STATE_BUCKETS);
