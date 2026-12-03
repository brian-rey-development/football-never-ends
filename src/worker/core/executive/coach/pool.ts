import type { CoachExecutive } from "../../../../common/executiveTypes.ts";
import { hasOpenTenure } from "../kernel/tenure.ts";

// The pool of coaches who can be hired stays between these, so there is always someone to call and the store never fills with names nobody would hire
export const POOL_MIN = 10;
export const POOL_MAX = 30;
// A coach who has been out of work this long is not called any more, since the NFL rarely hires a head coach after three seasons away
export const MAX_SEASONS_OUT = 3;
// Past this age nobody offers a head coach job, though the people already in the store keep their pages
export const POOL_MAX_AGE = 70;

export const ageOf = (coach: CoachExecutive, season: number) =>
	season - coach.born.year;

export const isEmployed = (coach: CoachExecutive) =>
	hasOpenTenure(coach) ||
	coach.collegeStints.some((s) => s.endSeason === undefined);

const lastSeasonWorked = (coach: CoachExecutive) => {
	const seasons = [
		...coach.tenures.flatMap((t) => (t.end ? [t.end.season] : [])),
		...coach.collegeStints.flatMap((s) => (s.endSeason ? [s.endSeason] : [])),
	];
	return seasons.length === 0 ? undefined : Math.max(...seasons);
};

export const hasRetired = (coach: CoachExecutive) =>
	coach.tenures.at(-1)?.endReason === "retired";

export const neverWorked = (coach: CoachExecutive) =>
	coach.tenures.length === 0 && coach.collegeStints.length === 0;

// A coach who retired, aged out or stayed out of work too long drops out of the pool without leaving the store, because team histories link to his page
export const inPool = (coach: CoachExecutive, season: number) => {
	if (isEmployed(coach) || hasRetired(coach)) {
		return false;
	}
	if (ageOf(coach, season) > POOL_MAX_AGE) {
		return false;
	}
	const last = lastSeasonWorked(coach);
	return last === undefined || season - last <= MAX_SEASONS_OUT;
};

export const poolOf = (coaches: readonly CoachExecutive[], season: number) =>
	coaches.filter((coach) => inPool(coach, season));

// Only people nobody ever employed can be deleted, since everyone else has a page that team histories link to
export const deletable = (coach: CoachExecutive) => neverWorked(coach);
