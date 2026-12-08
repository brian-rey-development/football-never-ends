import { PHASE } from "../../../../common/constants.ts";
import type { CoachExecutive } from "../../../../common/executiveTypes.ts";
import g from "../../../util/g.ts";
import { actualPhase } from "../../../util/actualPhase.ts";
import {
	publicEstimate,
	rankOf,
	starsOf,
} from "../kernel/attributes/reading.ts";
import { firstSeasonPlayed, lastSeasonPlayed } from "../kernel/tenure.ts";
import { COACH_GRADED, type CoachGraded } from "../kernel/coachSpec.ts";

type Grade = { stars: number; rank: number };

export type CoachGrades = Record<CoachGraded, Grade>;

export type CoachEstimates = Record<CoachGraded, number>;

// season is the last one completed, which is what lastCompletedSeason gives
export const seasonsObserved = (coach: CoachExecutive, season: number) => {
	const pro = coach.tenures.reduce(
		(total, tenure) =>
			total +
			Math.max(
				0,
				lastSeasonPlayed(tenure, season) - firstSeasonPlayed(tenure) + 1,
			),
		0,
	);
	const college = coach.collegeStints.reduce(
		(total, stint) =>
			total + Math.max(0, (stint.endSeason ?? season) - stint.startSeason + 1),
		0,
	);
	return pro + college;
};

// Before the playoffs end the current season is still being played, so only the one before it is a record
export const lastCompletedSeason = () =>
	g.get("season") - (actualPhase() > PHASE.PLAYOFFS ? 0 : 1);

export const estimatesOf = (
	coach: CoachExecutive,
	season: number,
	seed: number,
): CoachEstimates => {
	const observed = seasonsObserved(coach, season);
	return Object.fromEntries(
		COACH_GRADED.map((skill) => [
			skill,
			publicEstimate(coach.traits[skill], seed, coach.eid, skill, observed),
		]),
	) as CoachEstimates;
};

// Each coach is graded against the others in one pass, so a board of fifty coaches reads every estimate once
export const gradeBoard = (
	coaches: readonly CoachExecutive[],
	season: number,
	seed: number,
): Map<number, CoachGrades> => {
	const estimates = coaches.map((coach) => estimatesOf(coach, season, seed));
	return new Map(
		coaches.map((coach, i) => {
			const grades = Object.fromEntries(
				COACH_GRADED.map((skill) => {
					const field = estimates.map((e) => e[skill]);
					const mine = estimates[i]![skill];
					return [
						skill,
						{ stars: starsOf(mine, field), rank: rankOf(mine, field) },
					];
				}),
			) as CoachGrades;
			return [coach.eid, grades];
		}),
	);
};

// peers are the coaches he is ranked among, and he is counted once whether or not they include him
export const coachGrades = (
	coach: CoachExecutive,
	peers: readonly CoachExecutive[],
	season: number,
	seed: number,
): CoachGrades => {
	const field = [coach, ...peers.filter((peer) => peer.eid !== coach.eid)];
	return gradeBoard(field, season, seed).get(coach.eid)!;
};
