import type { CoachExecutive } from "../../../../common/executiveTypes.ts";
import type { JobSeason } from "../kernel/jobRecord.ts";
import { jobRecord } from "../kernel/jobRecord.ts";
import { estimatesOf } from "./grades.ts";
import type { CoachSkill } from "../kernel/coachSpec.ts";

// How the front offices rate a coach: mostly what his skills read as, and the rest what his teams did. The NFL hires on both, a coordinator with a great unit and a head coach with a winning record.
const SKILL_SHARE = 0.6;
// A record counts in full after about four seasons, two seasons of games being as much as it takes to say he is no fluke
const PRIOR_GAMES = 34;
const EVEN = 0.5;
// Hiring follows reputation in every league, a neutral one included, so a skill added to the grades does not join it by itself
const REPUTATION_SKILLS = [
	"development",
	"offense",
	"defense",
] as const satisfies readonly CoachSkill[];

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

export const reputationOf = (
	coach: CoachExecutive,
	rows: readonly JobSeason[],
	season: number,
	seed: number,
): Reputation => {
	const estimates = estimatesOf(coach, season, seed);
	const skills =
		REPUTATION_SKILLS.reduce((sum, skill) => sum + estimates[skill], 0) /
		REPUTATION_SKILLS.length;
	const record = recordScore(recordLine(coach, rows, season));
	return {
		reputation: SKILL_SHARE * skills + (1 - SKILL_SHARE) * record,
		recordScore: record,
	};
};
