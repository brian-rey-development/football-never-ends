import { SCOUTING_CONSTANTS } from "./constants.ts";
const MEASURABLE_RATINGS: ReadonlySet<string> = new Set(["spd", "stre"]);

const EXACT_RATINGS: ReadonlySet<string> = new Set(["hgt"]);

export const isExactRating = (ratingKey: string) =>
	EXACT_RATINGS.has(ratingKey);

const isMeasurable = (ratingKey: string) => MEASURABLE_RATINGS.has(ratingKey);

export const getMeasurableMultiplier = (ratingKey: string) =>
	isMeasurable(ratingKey) ? SCOUTING_CONSTANTS.MEASURABLE_MULTIPLIER : 1;
