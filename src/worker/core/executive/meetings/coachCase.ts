import type {
	Executive,
	ExecutiveTenure,
} from "../../../../common/executiveTypes.ts";
import type { MeetingCoachCase } from "../../../../common/meetingsTypes.ts";
import g from "../../../util/g.ts";
import {
	jobRecord,
	loadJobSeasons,
	type JobRecord,
	type JobSeason,
} from "../kernel/jobRecord.ts";

// A winning share an owner will not throw away, about 10 wins in a 17 game season
const WINNING_PCT = 0.6;

type Tally = Pick<JobRecord, "won" | "lost" | "tied">;

const gamesOf = (record: Tally) => record.won + record.lost + record.tied;

export const winPctOf = (record: Tally) => {
	const games = gamesOf(record);
	return games === 0 ? undefined : (record.won + record.tied / 2) / games;
};

const inPlayoffsNow = (rows: readonly JobSeason[], season: number) =>
	rows.some((row) => row.season === season && row.playoffRoundsWon >= 0);

// NFL owners give a coach they hired at least a full season, so the honeymoon lasts one season of games; a coach from before the league's first season is past it
const isNew = (tenure: ExecutiveTenure, record: JobRecord) =>
	tenure.start.season >= g.get("startingSeason") &&
	gamesOf(record) < g.get("numGames");

const isWinning = (
	record: JobRecord,
	rows: readonly JobSeason[],
	season: number,
) => {
	const pct = winPctOf(record);
	const proven =
		gamesOf(record) >= g.get("numGames") &&
		pct !== undefined &&
		pct >= WINNING_PCT;
	return proven || inPlayoffsNow(rows, season);
};

export const coachCaseOf = (
	tenure: ExecutiveTenure,
	rows: readonly JobSeason[],
): MeetingCoachCase => {
	const season = g.get("season");
	const record = jobRecord([tenure], rows, season);
	return {
		isNew: isNew(tenure, record),
		winning: isWinning(record, rows, season),
		since: tenure.start.season,
		won: record.won,
		lost: record.lost,
		tied: record.tied,
		playoffs: record.playoffAppearances,
	};
};

// What an owner weighs before letting the head coach go: the coach's time with this team and what it has won
export const loadCoachCase = async (coach: Executive, tid: number) => {
	const tenure = coach.tenures.find(
		(t) => t.end === undefined && t.tid === tid,
	);
	return tenure === undefined
		? undefined
		: coachCaseOf(tenure, await loadJobSeasons([tenure]));
};
