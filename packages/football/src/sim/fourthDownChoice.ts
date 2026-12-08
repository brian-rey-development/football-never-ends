import { clamp } from "@fne/kernel";
import {
	FOURTH_DOWN_CONVERSION,
	FOURTH_DOWN_QUALITY_SLOPE,
	FOURTH_DOWN_VALUE_CENTRE,
	lookupFourthDownRates,
	PUNT_LANDING,
	type FourthDownSituation,
} from "../generated/fourthDownRates.ts";
import { MIN_ATTEMPT_MAKE_PROB } from "./fourthDownRules.ts";
import {
	fourthDownValueGap,
	type FourthDownClock,
	type FourthDownValueTables,
} from "./fourthDownValue.ts";
import { boundedLogit, shiftLogOdds } from "./situation.ts";
import type { DefenseComposites, OffenseComposites } from "./talentPassOdds.ts";
import type { PlayerGameSim } from "./types.ts";

// Mean composites of kickers in generated leagues, so the kicker adjustment is zero for a league-average kicker
const AVERAGE_KICKER_POWER = 0.63;
const AVERAGE_KICKER_ACCURACY = 0.63;

// Mean offense minus defense composite gaps seen in simulated games, removed so an average matchup does not move the odds
const MEAN_RUN_EDGE = 0.085;
const MEAN_PASS_EDGE = 0.026;

const MIN_MAKE_PROB = 0.05;
const MAX_MAKE_PROB = 0.97;

const KICKER_FIELD_GOAL_WEIGHT = 0.8;
const MAX_KICKER_FIELD_GOAL_SHIFT = 1.5;
const KICKER_GO_WEIGHT = 0.2;
const MAX_KICKER_GO_SHIFT = 0.4;

const EDGE_WEIGHT = 2;
const MAX_EDGE_SHIFT = 0.3;
const RUN_WEIGHT_AT_ONE_YARD = 1;
const RUN_WEIGHT_FADE_YARDS = 4;

const MAX_GO_PROB = 0.99;
const MAX_TENDENCY_SHIFT = 3;

const VALUE_TABLES: FourthDownValueTables = {
	conversion: FOURTH_DOWN_CONVERSION,
	puntLanding: PUNT_LANDING,
};

// The head coach's game management in standard deviations from the norm, with the clock a call is valued on
export type FourthDownManagement = FourthDownClock & { skill: number };

export type FourthDownInput = FourthDownSituation & {
	probMakeFieldGoal: number;
	probMakeFieldGoalAverageKicker: number;
	offenseEdge: number;
	teamTendency: number;
	goFactor: number;
	neverPunt: boolean;
	management?: FourthDownManagement;
};

export type FourthDownProbabilities = {
	go: number;
	fieldGoal: number;
	punt: number;
};

const bound = (value: number, limit: number) =>
	Number.isFinite(value) ? clamp(value, -limit, limit) : 0;

export const averageKicker = (
	kicker: PlayerGameSim,
	compositeScale = 1,
): PlayerGameSim => ({
	...kicker,
	compositeRating: {
		...kicker.compositeRating,
		kickingPower: AVERAGE_KICKER_POWER * compositeScale,
		kickingAccuracy: AVERAGE_KICKER_ACCURACY * compositeScale,
	},
});

export const offenseEdge = (
	toGo: number,
	offense: OffenseComposites,
	defense: DefenseComposites,
) => {
	const fade = (toGo - 1) / RUN_WEIGHT_FADE_YARDS;
	const runWeight = clamp(RUN_WEIGHT_AT_ONE_YARD - fade, 0, 1);
	const runEdge =
		(offense.rushing + offense.runBlocking) / 2 -
		defense.runStopping -
		MEAN_RUN_EDGE;
	const passEdge =
		(offense.receiving + offense.passBlocking) / 2 -
		(defense.passRushing + defense.passCoverage) / 2 -
		MEAN_PASS_EDGE;
	return runWeight * runEdge + (1 - runWeight) * passEdge;
};

const makeGap = (probMake: number, probMakeAverage: number) => {
	const clamped = (p: number) =>
		boundedLogit(clamp(p, MIN_MAKE_PROB, MAX_MAKE_PROB));
	return clamped(probMake) - clamped(probMakeAverage);
};

// Leans a good coach toward the downs where going is worth more than usual, and a bad one away from them
const managementShift = ({ management, ...spot }: FourthDownInput) => {
	if (!management?.skill) {
		return 0;
	}
	const gap = fourthDownValueGap({ ...spot, ...management }, VALUE_TABLES);
	return gap === undefined
		? 0
		: FOURTH_DOWN_QUALITY_SLOPE *
				management.skill *
				(gap - FOURTH_DOWN_VALUE_CENTRE);
};

const goShiftOf = (input: FourthDownInput, kickerGap: number) =>
	bound(input.teamTendency, MAX_TENDENCY_SHIFT) +
	bound(EDGE_WEIGHT * input.offenseEdge, MAX_EDGE_SHIFT) +
	bound(-KICKER_GO_WEIGHT * kickerGap, MAX_KICKER_GO_SHIFT) +
	managementShift(input);

export const fourthDownProbabilities = (
	input: FourthDownInput,
): FourthDownProbabilities => {
	const rates = lookupFourthDownRates(input);
	const gap = makeGap(
		input.probMakeFieldGoal,
		input.probMakeFieldGoalAverageKicker,
	);
	const canKick = input.probMakeFieldGoal >= MIN_ATTEMPT_MAKE_PROB;
	const kickShare = canKick
		? shiftLogOdds(
				rates.fieldGoalWhenKicking,
				bound(KICKER_FIELD_GOAL_WEIGHT * gap, MAX_KICKER_FIELD_GOAL_SHIFT),
			)
		: 0;
	if (input.neverPunt) {
		return { go: 1 - kickShare, fieldGoal: kickShare, punt: 0 };
	}
	const goFactor = Number.isFinite(input.goFactor) ? input.goFactor : 1;
	const shifted = shiftLogOdds(rates.go, goShiftOf(input, gap));
	const go = clamp(shifted * goFactor, 0, MAX_GO_PROB);
	return {
		go,
		fieldGoal: (1 - go) * kickShare,
		punt: (1 - go) * (1 - kickShare),
	};
};
