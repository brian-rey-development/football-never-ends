import { clamp } from "@fne/kernel";
import { winProbability } from "../model/matchModel/index.ts";
import { MIN_ATTEMPT_MAKE_PROB } from "./fourthDownRules.ts";

const MIN_PUNT_YARDS_TO_GOAL = 36;
export const PUNT_BUCKET_YARDS = 5;
export const PUNT_FIRST_BUCKET = Math.floor(
	MIN_PUNT_YARDS_TO_GOAL / PUNT_BUCKET_YARDS,
);
export const MAX_CONVERSION_DISTANCE = 15;

// Past this many points of win probability a call is already obvious, and the model's own error would dominate the shift
const MAX_VALUE_GAP = 5;
const PERCENT = 100;
const FIELD_LENGTH = 100;
const SERIES_YARDS = 10;
const PLAY_SECONDS_ON_FOURTH_DOWN = 6;
const TOUCHDOWN_POINTS = 7;
const FIELD_GOAL_POINTS = 3;
const KICKOFF_YARDS_TO_GOAL = 70;
// A missed kick is spotted where it was held, and never closer to the receiving team's goal line than their 20
const HOLD_YARDS_BEHIND_LINE = 8;
const MISSED_KICK_MAX_YARDS_TO_GOAL = 80;

export type FourthDownClock = {
	// NFL-equivalent seconds left in regulation, see nflSecondsLeft
	secondsLeft: number;
	timeoutsOffense: number;
	timeoutsDefense: number;
};

export type FourthDownValueSpot = FourthDownClock & {
	toGo: number;
	yardsToGoal: number;
	scoreDiff: number;
	probMakeFieldGoal: number;
};

export type FourthDownValueTables = {
	// League conversion rate by yards to go, from 1 to MAX_CONVERSION_DISTANCE
	conversion: readonly number[];
	// Mean yards to goal of the receiving team, by PUNT_BUCKET_YARDS of the punting spot from PUNT_FIRST_BUCKET
	puntLanding: readonly number[];
};

// The win model cannot see that the team ahead can kneel the clock out, so late in the final period it has a trailing offense punting fourth and long from its own end. The value of a call is trusted only before then
export const valueModelApplies = (quarter: number, numPeriods: number) =>
	quarter < numPeriods;

type Possession = { scoreDiff: number; yardsToGoal: number };

const firstDownWinProbability = (
	{ scoreDiff, yardsToGoal }: Possession,
	clock: FourthDownClock,
) =>
	winProbability({
		scoreDiff,
		secondsLeft: Math.max(0, clock.secondsLeft - PLAY_SECONDS_ON_FOURTH_DOWN),
		timeoutsOffense: clock.timeoutsOffense,
		timeoutsDefense: clock.timeoutsDefense,
		spread: 0,
		situation: {
			down: 1,
			toGo: Math.min(SERIES_YARDS, yardsToGoal),
			yardsToGoal,
		},
	});

// Our chance of winning once the other team has the ball
const afterHandingOver = (
	spot: FourthDownValueSpot,
	{ scoreDiff, yardsToGoal }: Possession,
) =>
	1 -
	firstDownWinProbability(
		{ scoreDiff: -scoreDiff, yardsToGoal },
		{
			secondsLeft: spot.secondsLeft,
			timeoutsOffense: spot.timeoutsDefense,
			timeoutsDefense: spot.timeoutsOffense,
		},
	);

const afterConverting = (spot: FourthDownValueSpot) =>
	spot.toGo >= spot.yardsToGoal
		? afterHandingOver(spot, {
				scoreDiff: spot.scoreDiff + TOUCHDOWN_POINTS,
				yardsToGoal: KICKOFF_YARDS_TO_GOAL,
			})
		: firstDownWinProbability(
				{
					scoreDiff: spot.scoreDiff,
					yardsToGoal: spot.yardsToGoal - spot.toGo,
				},
				spot,
			);

const goValue = (
	spot: FourthDownValueSpot,
	{ conversion }: FourthDownValueTables,
) => {
	const distance = clamp(Math.round(spot.toGo), 1, MAX_CONVERSION_DISTANCE);
	const converts = conversion[distance - 1]!;
	const stopped = afterHandingOver(spot, {
		scoreDiff: spot.scoreDiff,
		yardsToGoal: FIELD_LENGTH - spot.yardsToGoal,
	});
	return converts * afterConverting(spot) + (1 - converts) * stopped;
};

const fieldGoalValue = (spot: FourthDownValueSpot) => {
	const make = spot.probMakeFieldGoal;
	if (make < MIN_ATTEMPT_MAKE_PROB) {
		return undefined;
	}
	const made = afterHandingOver(spot, {
		scoreDiff: spot.scoreDiff + FIELD_GOAL_POINTS,
		yardsToGoal: KICKOFF_YARDS_TO_GOAL,
	});
	const missed = afterHandingOver(spot, {
		scoreDiff: spot.scoreDiff,
		yardsToGoal: Math.min(
			MISSED_KICK_MAX_YARDS_TO_GOAL,
			FIELD_LENGTH - HOLD_YARDS_BEHIND_LINE - spot.yardsToGoal,
		),
	});
	return make * made + (1 - make) * missed;
};

const puntValue = (
	spot: FourthDownValueSpot,
	{ puntLanding }: FourthDownValueTables,
) => {
	if (spot.yardsToGoal < MIN_PUNT_YARDS_TO_GOAL) {
		return undefined;
	}
	const bucket =
		Math.floor(spot.yardsToGoal / PUNT_BUCKET_YARDS) - PUNT_FIRST_BUCKET;
	return afterHandingOver(spot, {
		scoreDiff: spot.scoreDiff,
		yardsToGoal: puntLanding[clamp(bucket, 0, puntLanding.length - 1)]!,
	});
};

// Win probability of going for it minus that of the better kick, in points of probability. Undefined where neither kick is an option
export const fourthDownValueGap = (
	spot: FourthDownValueSpot,
	tables: FourthDownValueTables,
) => {
	const kicks = [fieldGoalValue(spot), puntValue(spot, tables)].filter(
		(value) => value !== undefined,
	);
	if (kicks.length === 0) {
		return undefined;
	}
	const gap = PERCENT * (goValue(spot, tables) - Math.max(...kicks));
	return clamp(gap, -MAX_VALUE_GAP, MAX_VALUE_GAP);
};
