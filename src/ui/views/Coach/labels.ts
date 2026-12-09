import type { CoachScheme } from "../../../common/executiveTypes.ts";
import type {
	GradedSkill,
	StaffBackground,
} from "../../../common/staffSkills.ts";
import { copy, fill } from "../../copy.ts";
import { recordText } from "@fne/ui";

type Job = { won: number; lost: number; tied?: number };

export const BACKGROUND_LABEL: Record<StaffBackground, string> =
	copy.staffTerms.coachBackground;

// The skills whose label cannot say what they cover or where their effect stops
export const GRADE_TIPS: Partial<Record<GradedSkill, string>> =
	copy.staffTerms.gradeTips;

export const offenseLabel = (scheme: Pick<CoachScheme, "offense">) =>
	copy.staffTerms.offense[scheme.offense];

export const defenseLabel = (scheme: Pick<CoachScheme, "defense">) =>
	copy.staffTerms.defense[scheme.defense];

// The sides a coach has a scheme for, offense first
export const sideLabels = ({ offense, defense }: Partial<CoachScheme>) => [
	...(offense ? [offenseLabel({ offense })] : []),
	...(defense ? [defenseLabel({ defense })] : []),
];

// The sides in their short names, for a table too tight to repeat offense and defense on every row
export const shortSideLabels = ({ offense, defense }: Partial<CoachScheme>) => [
	...(offense ? [copy.staffTerms.offenseShort[offense]] : []),
	...(defense ? [copy.staffTerms.defenseShort[defense]] : []),
];

const gamesPlayed = (job: Job) => job.won + job.lost + (job.tied ?? 0);

export const winPct = (job: Job) =>
	gamesPlayed(job) === 0
		? undefined
		: (job.won + (job.tied ?? 0) / 2) / gamesPlayed(job);

export const pctText = (value: number | undefined) => {
	if (value === undefined) {
		return copy.coaches.none;
	}
	return value >= 1 ? "1.000" : value.toFixed(3).slice(1);
};

export const jobRecordText = (job: Job) =>
	gamesPlayed(job) === 0
		? copy.coaches.none
		: recordText(job.won, job.lost, job.tied ?? 0);

export type Result = {
	playoffRoundsWon: number;
	numPlayoffRounds: number;
	inProgress: boolean;
};

const RESULT = copy.coach.career.result;

export const resultText = (row: Result) => {
	if (row.inProgress) {
		return RESULT.inProgress;
	}
	if (row.playoffRoundsWon < 0) {
		return RESULT.missed;
	}
	if (row.playoffRoundsWon >= row.numPlayoffRounds) {
		return RESULT.champions;
	}
	return row.playoffRoundsWon === row.numPlayoffRounds - 1
		? RESULT.lostFinal
		: fill(RESULT.lostRound, { round: row.playoffRoundsWon + 1 });
};
