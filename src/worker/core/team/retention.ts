import { clamp } from "@fne/kernel";
import { ageFactor, applyIfPositive } from "../executive/index.ts";
import type { TeamTraits } from "../executive/index.ts";
import type { Team } from "../../../common/types/team.ts";
import g from "../../util/g.ts";
import { getContractStartSeason } from "../../util/getContractStartSeason.ts";

// In value change units, which are roughly the scale of a marginal player's dv
export const RESIGN_SLACK_UNIT = 2;

const BASE_SKIP_PROBABILITY = 0.5;
const MIN_SKIP_PROBABILITY = 0.2;
const MAX_SKIP_PROBABILITY = 0.8;

// Only a GM's own draftees are protected, and only when his endowment moves the loyalty off 1
const loyaltyOf = (
	drafted: boolean,
	team: TeamTraits | undefined,
	pick: (team: TeamTraits) => number,
) => (team && drafted ? pick(team) : 1);

// Per year of age in log units. At the bottom of a roster players are a few points of value apart, so five years of age is worth about six of them.
export const STRATEGY_CUT_AGE_LOG_STEP = 0.03;
export const CUT_REFERENCE_AGE = 27;

// Football only. A rebuilding team keeps the younger of two players it values alike and a contending team the older.
export type CutLean = { age: number; strategy: Team["strategy"] };

const cutAgeFactor = (lean: CutLean | undefined) =>
	lean === undefined
		? 1
		: ageFactor(
				lean.strategy === "contending"
					? STRATEGY_CUT_AGE_LOG_STEP
					: -STRATEGY_CUT_AGE_LOG_STEP,
				lean.age,
				CUT_REFERENCE_AGE,
			);

export const retentionKey = (
	value: number,
	drafted: boolean,
	team: TeamTraits | undefined,
	lean?: CutLean,
): number => {
	const loyalty = loyaltyOf(drafted, team, (t) => t.knobs.dropLoyalty);
	const age = cutAgeFactor(lean);
	return applyIfPositive(value, age === 1 ? loyalty : loyalty * age);
};

export const resignSlack = (
	drafted: boolean,
	team: TeamTraits | undefined,
): number => {
	const loyalty = loyaltyOf(drafted, team, (t) => t.knobs.resignLoyalty);
	return loyalty === 1 ? 0 : RESIGN_SLACK_UNIT * (loyalty - 1);
};

// In value change units per year of age away from the reference. A contending team stretches to keep an older player and a rebuilding team to keep a younger one.
export const STRATEGY_RESIGN_SLACK_STEP = 0.05;
const RESIGN_AGE_SPAN = 6;

export const strategyResignSlack = (lean: CutLean | undefined): number => {
	if (lean === undefined) {
		return 0;
	}
	const years = clamp(
		lean.age - CUT_REFERENCE_AGE,
		-RESIGN_AGE_SPAN,
		RESIGN_AGE_SPAN,
	);
	const sign = lean.strategy === "contending" ? 1 : -1;
	return sign * years * STRATEGY_RESIGN_SLACK_STEP;
};

export const resignSkipProbability = (
	drafted: boolean,
	team: TeamTraits | undefined,
): number => {
	const loyalty = loyaltyOf(drafted, team, (t) => t.knobs.resignLoyalty);
	return loyalty === 1
		? BASE_SKIP_PROBABILITY
		: clamp(
				BASE_SKIP_PROBABILITY / loyalty,
				MIN_SKIP_PROBABILITY,
				MAX_SKIP_PROBABILITY,
			);
};

// The seasons a contract signed now can end in, the same limits normalizeContractDemands works to
export const leagueContractBounds = () => {
	const start = getContractStartSeason();
	return {
		min: start + g.get("minContractLength") - 1,
		max: start + g.get("maxContractLength") - 1,
	};
};

const BASE_WALK_PROBABILITY = 0.1;
const MIN_WALK_PROBABILITY = 0.01;
const MAX_WALK_PROBABILITY = 0.4;
const WALK_REFERENCE_VALUE = 55;
const WALK_VALUE_SLOPE = 0.04;
const MIN_VALUE_FACTOR = 0.2;
const MAX_VALUE_FACTOR = 1.6;
const CAP_USE_EXPONENT = 3;

export type WalkInputs = {
	// The chance the player is willing to stay, from his mood
	probWilling: number;
	// Next season's payroll with his new deal, as a share of what the team lets itself spend
	capUse: number;
	// What the team believes he is worth
	value: number;
};

// The chance that a deal both sides want still falls through. It used to be one in ten for everybody, so a star walked as often as a backup. Now a happy player, a team with room and a player the team rates highly each make it rarer, and the draw that decides it is kept.
export const resignWalkProbability = ({
	probWilling,
	capUse,
	value,
}: WalkInputs): number => {
	const mood = 1.5 - clamp(probWilling, 0, 1);
	const cap = 0.5 + clamp(capUse, 0, 1) ** CAP_USE_EXPONENT;
	const worth = clamp(
		1 + (WALK_REFERENCE_VALUE - value) * WALK_VALUE_SLOPE,
		MIN_VALUE_FACTOR,
		MAX_VALUE_FACTOR,
	);
	return clamp(
		BASE_WALK_PROBABILITY * mood * cap * worth,
		MIN_WALK_PROBABILITY,
		MAX_WALK_PROBABILITY,
	);
};
