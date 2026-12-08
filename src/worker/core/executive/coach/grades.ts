import { PHASE } from "../../../../common/constants.ts";
import {
	GRADED_SKILLS,
	type GradedSkill,
} from "../../../../common/staffSkills.ts";
import g from "../../../util/g.ts";
import { actualPhase } from "../../../util/actualPhase.ts";
import {
	publicEstimate,
	rankOf,
	starsOf,
} from "../kernel/attributes/reading.ts";
import type { CoachingExecutive } from "../kernel/roles.ts";
import {
	firstSeasonPlayed,
	hasOpenTenure,
	lastSeasonPlayed,
} from "../kernel/tenure.ts";
import { inPool } from "./pool.ts";

type Grade = { stars: number; rank: number };

// The graded skills of one role, so a head coach has no coordinator skills and the reverse
export type StaffGrades = Partial<Record<GradedSkill, Grade>>;

const stintsOf = (person: CoachingExecutive) =>
	person.role === "coach" ? person.collegeStints : [];

// season is the last one completed, which is what lastCompletedSeason gives
export const seasonsObserved = (coach: CoachingExecutive, season: number) => {
	const pro = coach.tenures.reduce(
		(total, tenure) =>
			total +
			Math.max(
				0,
				lastSeasonPlayed(tenure, season) - firstSeasonPlayed(tenure) + 1,
			),
		0,
	);
	const college = stintsOf(coach).reduce(
		(total, stint) =>
			total + Math.max(0, (stint.endSeason ?? season) - stint.startSeason + 1),
		0,
	);
	return pro + college;
};

// Before the playoffs end the current season is still being played, so only the one before it is a record
export const lastCompletedSeason = () =>
	g.get("season") - (actualPhase() > PHASE.PLAYOFFS ? 0 : 1);

export const estimatesOf = <K extends string>(
	coach: CoachingExecutive,
	skills: readonly K[],
	season: number,
	seed: number,
): Record<K, number> => {
	const observed = seasonsObserved(coach, season);
	const traits: Record<string, number> = { ...coach.traits };
	return Object.fromEntries(
		skills.map((skill) => [
			skill,
			publicEstimate(traits[skill]!, seed, coach.eid, skill, observed),
		]),
	) as Record<K, number>;
};

// The people of a role who are ranked: those in a job, and the head coaches waiting for one
export const gradedField = <P extends CoachingExecutive>(
	people: readonly P[],
	season: number,
) =>
	people.filter(
		(person) =>
			hasOpenTenure(person) ||
			(person.role === "coach" && inPool(person, season)),
	);

// Each coach is graded against the others of his role in one pass, so a board of fifty coaches reads every estimate once
export const gradeBoard = (
	coaches: readonly CoachingExecutive[],
	season: number,
	seed: number,
): Map<number, StaffGrades> => {
	const role = coaches[0]?.role ?? "coach";
	const skills: readonly GradedSkill[] = GRADED_SKILLS[role];
	const estimates = coaches.map((coach) =>
		estimatesOf(coach, skills, season, seed),
	);
	return new Map(
		coaches.map((coach, i) => {
			const grades: StaffGrades = Object.fromEntries(
				skills.map((skill) => {
					const field = estimates.map((e) => e[skill]);
					const mine = estimates[i]![skill];
					return [
						skill,
						{ stars: starsOf(mine, field), rank: rankOf(mine, field) },
					];
				}),
			);
			return [coach.eid, grades];
		}),
	);
};

// peers are the coaches he is ranked among, and he is counted once whether or not they include him
export const coachGrades = (
	coach: CoachingExecutive,
	peers: readonly CoachingExecutive[],
	season: number,
	seed: number,
): StaffGrades => {
	const field = [coach, ...peers.filter((peer) => peer.eid !== coach.eid)];
	return gradeBoard(field, season, seed).get(coach.eid)!;
};
