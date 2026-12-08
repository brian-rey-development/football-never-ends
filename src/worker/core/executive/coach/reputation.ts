import type { CoachExecutive } from "../../../../common/executiveTypes.ts";
import type { JobSeason } from "../kernel/jobRecord.ts";
import { jobRecord } from "../kernel/jobRecord.ts";
import { GRADED_SKILLS } from "../../../../common/staffSkills.ts";
import { getTraitMode } from "../kernel/traitMode.ts";
import { estimatesOf } from "./grades.ts";

// How the front offices rate a head coach: what his skills read as and what his teams did, half each
const DRAWN_RATING = { skills: GRADED_SKILLS.coach, skillShare: 0.5 };
// Hiring follows reputation in every league, so one without coach traits keeps rating as it did before the coordinators took over the units, and plays out the same
const TRAITLESS_RATING = {
	skills: ["development", "offense", "defense"] as const,
	skillShare: 0.6,
};
// A record counts in full after about four seasons, two seasons of games being as much as it takes to say he is no fluke
const PRIOR_GAMES = 34;
const EVEN = 0.5;

export type Reputation = {
	reputation: number;
	// His record as a head coach on the 0 to 1 scale, pulled to 0.5 while he has few games
	recordScore: number;
};

type Line = { won: number; lost: number; tied: number };

const collegeLine = (coach: CoachExecutive): Line =>
	coach.collegeStints.reduce(
		(total, stint) => ({
			won: total.won + stint.won,
			lost: total.lost + stint.lost,
			tied: total.tied,
		}),
		{ won: 0, lost: 0, tied: 0 },
	);

const gamesOf = (line: Line) => line.won + line.lost + line.tied;

// The pro rows come from loadJobSeasons on his tenures, and only the seasons his tenures cover count
const recordLine = (
	coach: CoachExecutive,
	rows: readonly JobSeason[],
	season: number,
): Line => {
	const pro = jobRecord(coach.tenures, rows, season);
	const college = collegeLine(coach);
	return {
		won: pro.won + college.won,
		lost: pro.lost + college.lost,
		tied: pro.tied + college.tied,
	};
};

export const recordScore = (line: Line) => {
	const games = gamesOf(line);
	if (games === 0) {
		return EVEN;
	}
	const pct = (line.won + line.tied / 2) / games;
	return EVEN + (pct - EVEN) * (games / (games + PRIOR_GAMES));
};

const skillScore = (coach: CoachExecutive, season: number, seed: number) => {
	const rating = getTraitMode() === "drawn" ? DRAWN_RATING : TRAITLESS_RATING;
	const skills: readonly (keyof CoachExecutive["traits"])[] = rating.skills;
	const estimates = estimatesOf(coach, skills, season, seed);
	const total = skills.reduce((sum, skill) => sum + estimates[skill], 0);
	return { score: total / skills.length, share: rating.skillShare };
};

export const reputationOf = (
	coach: CoachExecutive,
	rows: readonly JobSeason[],
	season: number,
	seed: number,
): Reputation => {
	const { score, share } = skillScore(coach, season, seed);
	const record = recordScore(recordLine(coach, rows, season));
	return {
		reputation: share * score + (1 - share) * record,
		recordScore: record,
	};
};
