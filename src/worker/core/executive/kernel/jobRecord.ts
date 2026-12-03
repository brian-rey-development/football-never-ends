import { PHASE } from "../../../../common/constants.ts";
import type { ExecutiveTenure } from "../../../../common/executiveTypes.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { lastSeasonInCharge, tenureCovers } from "./tenure.ts";

export type JobSeason = {
	tid: number;
	season: number;
	won: number;
	lost: number;
	tied: number;
	playoffRoundsWon: number;
	numPlayoffRounds: number;
};

export type JobRecord = {
	seasons: number;
	won: number;
	lost: number;
	tied: number;
	playoffAppearances: number;
	titles: number;
};

const EMPTY: JobRecord = {
	seasons: 0,
	won: 0,
	lost: 0,
	tied: 0,
	playoffAppearances: 0,
	titles: 0,
};

// One team season per tid and season, even when two tenures of a GM touch the same one
const KEY = 100_000;

const gamesPlayed = (row: JobSeason) => row.won + row.lost + row.tied;

const isTitle = (row: JobSeason) =>
	row.numPlayoffRounds > 0 && row.playoffRoundsWon === row.numPlayoffRounds;

const covered = (tenures: readonly ExecutiveTenure[], row: JobSeason) =>
	tenures.some((tenure) =>
		tenureCovers(tenure, row.tid, {
			season: row.season,
			phase: PHASE.REGULAR_SEASON,
		}),
	);

const add = (total: JobRecord, row: JobSeason): JobRecord => ({
	seasons: total.seasons + 1,
	won: total.won + row.won,
	lost: total.lost + row.lost,
	tied: total.tied + row.tied,
	playoffAppearances:
		total.playoffAppearances + (row.playoffRoundsWon >= 0 ? 1 : 0),
	titles: total.titles + (isTitle(row) ? 1 : 0),
});

// A season counts once a game was played in it, so a GM hired this week has no seasons yet
export const jobRecord = (
	tenures: readonly ExecutiveTenure[],
	rows: readonly JobSeason[],
	currentSeason: number,
): JobRecord =>
	rows
		.filter(
			(row) =>
				row.season <= currentSeason &&
				gamesPlayed(row) > 0 &&
				covered(tenures, row),
		)
		.reduce(add, EMPTY);

export const loadJobSeasons = async (
	tenures: readonly ExecutiveTenure[],
): Promise<JobSeason[]> => {
	const season = g.get("season");
	const found = await Promise.all(
		tenures.map((tenure) => {
			const last = lastSeasonInCharge(tenure, season);
			return idb.merged.teamSeasons.getAll({
				tid: tenure.tid,
				seasons: [tenure.start.season, last],
			});
		}),
	);
	const unique = new Map(
		found.flat().map((ts) => [ts.tid * KEY + ts.season, ts]),
	);
	return [...unique.values()].map((ts) => ({
		tid: ts.tid,
		season: ts.season,
		won: ts.won,
		lost: ts.lost,
		tied: ts.tied,
		playoffRoundsWon: ts.playoffRoundsWon,
		numPlayoffRounds: g.get("numGamesPlayoffSeries", ts.season).length,
	}));
};
