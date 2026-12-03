import type { CoachExecutive } from "../../../../common/executiveTypes.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import {
	coachGrades,
	gradeBoard,
	lastCompletedSeason,
	type CoachGrades,
} from "../coach/grades.ts";
import { inPool } from "../coach/pool.ts";
import { isCoach } from "../kernel/roles.ts";
import { hasOpenTenure } from "../kernel/tenure.ts";

export type CoachBoard = {
	coaches: CoachExecutive[];
	gradesOf: (coach: CoachExecutive) => CoachGrades;
	gradedAmong: (coach: CoachExecutive) => number;
};

// The field a coach is graded among, the same one gradesOf uses: head coaches in a job and those waiting for one
const isRanked = (coach: CoachExecutive, season: number) =>
	hasOpenTenure(coach) || inPool(coach, season);

// One executives read grades every coach, and a coach outside the field, such as a retired one, is ranked as if he had joined it
export const loadCoachBoard = async (): Promise<CoachBoard> => {
	const coaches = (await idb.cache.executives.getAll()).filter(isCoach);
	const season = lastCompletedSeason();
	const seed = g.get("scoutingSeed");
	const field = coaches.filter((coach) => isRanked(coach, season));
	const board = gradeBoard(field, season, seed);
	return {
		coaches,
		gradesOf: (coach) =>
			board.get(coach.eid) ?? coachGrades(coach, field, season, seed),
		gradedAmong: (coach) => field.length + (board.has(coach.eid) ? 0 : 1),
	};
};
