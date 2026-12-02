import { clamp } from "@fne/kernel";
import {
	END_OF_HALF_FADE_SECONDS,
	END_OF_HALF_KNOT_SECONDS,
	FIELD_YARDS,
	TO_GO_BOUNDS,
	bucketOf,
} from "./buckets.ts";
import type { SnapSituation } from "./types.ts";

// Indexed by down - 1, yards-to-go bucket, then yardsToGoal - 1
export type EpTable = readonly (readonly (readonly number[])[])[];

// surface ignores the clock. endOfHalf has a table per END_OF_HALF_KNOT_SECONDS entry, for the plays with little time left in a half
export type EpModel = {
	surface: EpTable;
	endOfHalf: readonly EpTable[];
};

export const lookupSurface = (
	table: EpTable,
	{ down, toGo, yardsToGoal }: SnapSituation,
): number => {
	const yards = clamp(Math.round(yardsToGoal), 1, FIELD_YARDS);
	const needed = clamp(Math.round(toGo), 1, yards);
	return table[down - 1]![bucketOf(TO_GO_BOUNDS, needed)]![yards - 1]!;
};

// Between two clock knots the expected points slide linearly, so a play does not jump in value when the clock crosses a band edge
export const lookupExpectedPoints = (
	{ surface, endOfHalf }: EpModel,
	s: SnapSituation,
): number => {
	const left = s.halfSecondsLeft;
	if (left === undefined || left >= END_OF_HALF_FADE_SECONDS) {
		return lookupSurface(surface, s);
	}
	const times = [...END_OF_HALF_KNOT_SECONDS, END_OF_HALF_FADE_SECONDS];
	const tables = [...endOfHalf, surface];
	const upper = times.findIndex((t) => left <= t);
	if (upper === 0) {
		return lookupSurface(tables[0]!, s);
	}
	const low = lookupSurface(tables[upper - 1]!, s);
	const share =
		(left - times[upper - 1]!) / (times[upper]! - times[upper - 1]!);
	return low + share * (lookupSurface(tables[upper]!, s) - low);
};
