import type {
	CoachBackground,
	CoachExecutive,
	CoachScheme,
	CollegeStint,
} from "../../../../common/executiveTypes.ts";
import type { GameAttributesLeague } from "../../../../common/types/gameAttributes.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import {
	isCoach,
	isCoaching,
	type CoachingExecutive,
} from "../kernel/roles.ts";
import {
	jobRecord,
	loadJobSeasons,
	type JobRecord,
	type JobSeason,
} from "../kernel/jobRecord.ts";
import { tenureCovers } from "../kernel/tenure.ts";
import { PHASE } from "../../../../common/constants.ts";
import {
	gradeBoard,
	gradedField,
	lastCompletedSeason,
	type StaffGrades,
} from "./grades.ts";
import { ageOf, poolOf } from "./pool.ts";
import { reputationOf } from "./reputation.ts";

// A season of a coach's pro career, one row for each team season his tenures cover
type CoachCareerSeason = JobSeason;

export type CoachCareer = {
	seasons: CoachCareerSeason[];
	college: CollegeStint[];
};

// Public facts only. The traits, the archetype and the rapport never leave the worker.
export type AvailableCoach = {
	eid: number;
	firstName: string;
	lastName: string;
	gender: GameAttributesLeague["gender"];
	age: number;
	background: CoachBackground;
	scheme: CoachScheme;
	grades: StaffGrades;
	pro: JobRecord;
	college: { seasons: number; won: number; lost: number };
};

const covered = (coach: CoachingExecutive, row: JobSeason) =>
	row.won + row.lost + row.tied > 0 &&
	coach.tenures.some((tenure) =>
		tenureCovers(tenure, row.tid, {
			season: row.season,
			phase: PHASE.REGULAR_SEASON,
		}),
	);

// Pro seasons by team from his tenures, and a head coach's college stints beside them
export const coachCareer = async (
	coach: CoachingExecutive,
): Promise<CoachCareer> => ({
	seasons: (await loadJobSeasons(coach.tenures))
		.filter((row) => covered(coach, row))
		.toSorted((a, b) => a.season - b.season),
	college:
		coach.role === "coach"
			? coach.collegeStints.map((stint) => ({ ...stint }))
			: [],
});

const collegeSummary = (coach: CoachExecutive) => ({
	seasons: coach.collegeStints.reduce(
		(sum, s) =>
			sum + Math.max(0, (s.endSeason ?? g.get("season")) - s.startSeason + 1),
		0,
	),
	won: coach.collegeStints.reduce((sum, s) => sum + s.won, 0),
	lost: coach.collegeStints.reduce((sum, s) => sum + s.lost, 0),
});

// The grades with how many of his role they rank among, for a note such as No. 4 of 42
export const gradesAmong = async (
	eid: number,
): Promise<{ grades: StaffGrades; field: number } | undefined> => {
	const people = (await idb.cache.executives.getAll()).filter(isCoaching);
	const role = people.find((person) => person.eid === eid)?.role;
	const season = lastCompletedSeason();
	const peers = people.filter((person) => person.role === role);
	const field = gradedField(peers, season);
	const grades = gradeBoard(field, season, g.get("scoutingSeed")).get(eid);
	return grades && { grades, field: field.length };
};

// The coaches a team can hire, best reputation first, with the grades a front office would read
export const availableCoaches = async (): Promise<AvailableCoach[]> => {
	const coaches = (await idb.cache.executives.getAll()).filter(isCoach);
	const season = lastCompletedSeason();
	const seed = g.get("scoutingSeed");
	const pool = poolOf(coaches, season);
	const board = gradeBoard(gradedField(coaches, season), season, seed);
	const rows = await Promise.all(
		pool.map(async (coach) => {
			const seasons =
				coach.tenures.length > 0 ? await loadJobSeasons(coach.tenures) : [];
			return { coach, seasons, ...reputationOf(coach, seasons, season, seed) };
		}),
	);
	return rows
		.toSorted(
			(a, b) => b.reputation - a.reputation || a.coach.eid - b.coach.eid,
		)
		.map(({ coach, seasons }) => ({
			eid: coach.eid,
			firstName: coach.firstName,
			lastName: coach.lastName,
			gender: coach.gender,
			age: ageOf(coach, season),
			background: coach.background,
			scheme: coach.scheme,
			grades: board.get(coach.eid)!,
			pro: jobRecord(coach.tenures, seasons, season),
			college: collegeSummary(coach),
		}));
};
