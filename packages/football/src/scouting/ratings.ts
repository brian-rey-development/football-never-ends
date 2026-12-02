import { clamp } from "@fne/kernel";
import { RATINGS } from "../constants.ts";
import type { PlayerRatings, RatingKey } from "../types.ts";
import { createRatingKnowledge } from "./timeline.ts";
import type { TimelineStore } from "./timelineStore.ts";
import type { SdContext } from "./types.ts";

// Rating keys differ by sport, so rows are read through a plain record
export const asRecord = (
	value: Record<RatingKey, number>,
): Record<string, number> => value;

export const getRatingKeys = (row: PlayerRatings): string[] =>
	RATINGS.filter((key) => typeof asRecord(row)[key] === "number");

export const MIN_RATING = 0;
export const MAX_RATING = 100;

export const boundRating = (x: number) =>
	Math.round(clamp(x, MIN_RATING, MAX_RATING));

// The sd of the team's error in a rating, without the lean of its departments
export const ratingSd = (
	timelines: TimelineStore,
	ratingKey: string,
	context: SdContext,
) => Math.sqrt(createRatingKnowledge(timelines, context)(ratingKey).variance);
