import { countText } from "../../../common/countText.ts";
import type {
	CoachBackground,
	CoachScheme,
} from "../../../common/executiveTypes.ts";
import { copy, fill } from "../../copy.ts";
import { recordText } from "@fne/ui";

type Job = { won: number; lost: number; tied?: number };

export const BACKGROUND_LABEL: Record<CoachBackground, string> =
	copy.staffTerms.coachBackground;

export const offenseLabel = (scheme: CoachScheme) =>
	copy.staffTerms.offense[scheme.offense];

export const defenseLabel = (scheme: CoachScheme) =>
	copy.staffTerms.defense[scheme.defense];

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

export const seasonsText = (seasons: number) => countText(seasons, "season");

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
