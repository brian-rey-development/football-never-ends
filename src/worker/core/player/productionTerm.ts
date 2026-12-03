import { clamp01 } from "@fne/kernel";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";

// Most the public view moves a player's overall for his college production
export const PRODUCTION_BOUND = 3;
// A surprise of this many standard deviations earns about three quarters of the bound
export const SURPRISE_SCALE = 1.5;
// Pro seasons after his draft over which pro results replace the term
export const FADE_SEASONS = 3;
export const SEASON_WEIGHTS = { last: 0.65, previous: 0.35 };

const weightedSurprise = (surprises: number[]) => {
	const [previous, last] = surprises.slice(-2);
	if (previous === undefined || last === undefined) {
		return surprises[0] ?? 0;
	}
	return SEASON_WEIGHTS.previous * previous + SEASON_WEIGHTS.last * last;
};

const strength = (draftYear: number, season: number) =>
	clamp01(1 - (season - draftYear) / FADE_SEASONS);

// In overall points, what college production adds to the public view of a player. Zero without a college record, so a pro player never gets one.
export const productionTerm = (p: PlayerWithoutKey, season: number) => {
	const surprises = (p.collegeCareer?.seasons ?? []).flatMap((row) =>
		row.surprise === undefined ? [] : [row.surprise],
	);
	if (surprises.length === 0) {
		return 0;
	}
	const bounded =
		PRODUCTION_BOUND * Math.tanh(weightedSurprise(surprises) / SURPRISE_SCALE);
	return bounded * strength(p.draft.year, season);
};
