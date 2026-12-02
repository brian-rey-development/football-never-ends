import type { CollegePlayer } from "../types.ts";
import { eligibleEarly, leavesNow, SEASONS_BEFORE_DRAFT } from "./departure.ts";

const hasLeft = (p: CollegePlayer) => p.collegeCareer?.left !== undefined;

// Whether a pro team may scout him: in his last season, old enough to leave early, or already out and waiting for the draft
export const draftEligibleIn = (p: CollegePlayer, season: number) =>
	p.collegeCareer !== undefined &&
	(hasLeft(p) || leavesNow(p, season) || eligibleEarly(p, season));

// The first draft he can be in. The draft after a college season carries that season's year.
export const firstDraftYearIn = (p: CollegePlayer, season: number) => {
	const career = p.collegeCareer;
	if (career?.left) {
		return career.left.season;
	}
	if (!career || draftEligibleIn(p, season)) {
		return season;
	}
	return Math.max(season + 1, career.intakeSeason + SEASONS_BEFORE_DRAFT - 1);
};

// A college row keeps the draft year it was recruited with. The estimate model reads the draft year to tell a prospect from a pro, so it is handed the draft he can first be in.
export const asProspectIn = <
	P extends CollegePlayer & { draft: { year: number } },
>(
	p: P,
	season: number,
): P => ({
	...p,
	draft: { ...p.draft, year: firstDraftYearIn(p, season) },
});
