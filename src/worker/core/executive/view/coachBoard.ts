import type { StaffRole } from "../../../../common/staffSkills.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import {
	coachGrades,
	gradeBoard,
	gradedField,
	lastCompletedSeason,
	type StaffGrades,
} from "../coach/grades.ts";
import type { CoachingExecutive } from "../kernel/roles.ts";

type Of<R extends StaffRole> = Extract<CoachingExecutive, { role: R }>;

export type CoachBoard<P extends CoachingExecutive> = {
	coaches: P[];
	gradesOf: (coach: P) => StaffGrades;
	gradedAmong: (coach: P) => number;
};

// One executives read grades everyone of a role, and one outside the field, such as a retired coach, is ranked as if he had joined it
export const loadCoachBoard = async <R extends StaffRole>(
	role: R,
): Promise<CoachBoard<Of<R>>> => {
	const people = await idb.cache.executives.getAll();
	const coaches = people.filter(
		(person): person is Of<R> => person.role === role,
	);
	const season = lastCompletedSeason();
	const seed = g.get("scoutingSeed");
	const field = gradedField(coaches, season);
	const board = gradeBoard(field, season, seed);
	return {
		coaches,
		gradesOf: (coach) =>
			board.get(coach.eid) ?? coachGrades(coach, field, season, seed),
		gradedAmong: (coach) => field.length + (board.has(coach.eid) ? 0 : 1),
	};
};
