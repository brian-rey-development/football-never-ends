import { logistic } from "@fne/kernel";
import {
	completionFeatures,
	fieldGoalFeatures,
	type PassSituation,
} from "./features.ts";
import {
	COMPLETION_COEFFICIENTS,
	FIELD_GOAL_COEFFICIENTS,
} from "../../generated/advancedModel.ts";

const predict = (beta: readonly number[], x: readonly number[]) =>
	logistic(x.reduce((total, v, i) => total + v * beta[i]!, 0));

// Chance an NFL passer completes this throw, from what an observer sees: depth, down, distance and field position, never the ratings
export const expectedCompletionProbability = (situation: PassSituation) =>
	predict(COMPLETION_COEFFICIENTS, completionFeatures(situation));

// Chance an NFL kicker makes a field goal from this distance in yards
export const fieldGoalProbability = (distance: number) =>
	predict(FIELD_GOAL_COEFFICIENTS, fieldGoalFeatures(distance));
