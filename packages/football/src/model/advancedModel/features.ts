import { clamp } from "@fne/kernel";
const MIN_AIR_YARDS = -10;
const MAX_AIR_YARDS = 50;
const SQUARE_SCALE = 100;
const FIELD_SCALE = 100;
const THIRD_DOWN = 3;
const FOURTH_DOWN = 4;
// The fitted quadratic turns up near 75 yards, past any NFL try, so longer kicks are read as 70
const MAX_FIELD_GOAL_DISTANCE = 70;

export type PassSituation = {
	airYards: number;
	down: number;
	toGo: number;
	yardsToGoal: number;
};

// The order of the terms is the order of COMPLETION_COEFFICIENTS in generated/advancedModel.ts
export const completionFeatures = ({
	airYards,
	down,
	toGo,
	yardsToGoal,
}: PassSituation): number[] => {
	const air = clamp(airYards, MIN_AIR_YARDS, MAX_AIR_YARDS);
	return [
		1,
		air,
		(air * air) / SQUARE_SCALE,
		Math.log(Math.max(1, toGo)),
		yardsToGoal / FIELD_SCALE,
		down === THIRD_DOWN ? 1 : 0,
		down === FOURTH_DOWN ? 1 : 0,
	];
};

// The order of the terms is the order of FIELD_GOAL_COEFFICIENTS in generated/advancedModel.ts
export const fieldGoalFeatures = (distance: number): number[] => {
	const d = Math.min(distance, MAX_FIELD_GOAL_DISTANCE);
	return [1, d, (d * d) / SQUARE_SCALE];
};
