import { clamp } from "@fne/kernel";
import { DEFAULT_LEVEL, MAX_LEVEL, levelToEffect } from "@fne/football";
import { SALARY_CAP_SCALE_LEGACY } from "./constants.ts";

// Levels can be fractional, since the user sets spending in dollars and the level follows the amount exactly
export const levelToAmount = (level: number, salaryCap: number) => {
	// Denominator uses 2 * DEFAULT_LEVEL rather than MAX_LEVEL to allow for extra space at the top, and to keep DEFAULT_LEVEL in the middle
	return (
		Math.round(
			(salaryCap / SALARY_CAP_SCALE_LEGACY) * 1345 +
				(900 * (salaryCap / SALARY_CAP_SCALE_LEGACY) * (level - 1)) /
					(2 * DEFAULT_LEVEL - 1),
		) * 10
	);
};

export const levelForAmount = (amount: number, salaryCap: number) =>
	clamp(
		((amount / 10 - (salaryCap / SALARY_CAP_SCALE_LEGACY) * 1345) *
			(2 * DEFAULT_LEVEL - 1)) /
			((900 * salaryCap) / SALARY_CAP_SCALE_LEGACY) +
			1,
		1,
		MAX_LEVEL,
	);

// Scale the output of levelToEffect for use in game - these functions are centralized here so they can be used in the UI too
export const facilitiesEffectMood = (level: number) => {
	const effect = levelToEffect(level);
	return 2 * effect;
};
export const facilitiesEffectAttendance = (level: number) => {
	const effect = levelToEffect(level);

	// -0.0375 to 0.0375
	return 0.0375 * effect;
};
export const healthEffect = (level: number) => {
	const effect = levelToEffect(level);
	return -0.12 * effect;
};
export const coachingEffect = (level: number) => {
	const effect = levelToEffect(level);
	return 0.09 * effect;
};
