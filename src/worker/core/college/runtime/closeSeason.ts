import { planClose, SEASON_WEEKS, withSeededStream } from "@fne/college";
import { CollegeStream, deriveSeed, type Rng } from "@fne/kernel";
import type { CollegeSeason } from "@fne/college";
import {
	seasonDoc,
	stagePatch,
	stageRecord,
	stageRecordDelete,
} from "../io/db.ts";
import { rateSync } from "../ports/developSync.ts";
import { dropLive, revealedSeason, revealWeekIn } from "./reveal.ts";
import { breathe, exclusiveRun, type Run } from "./runs.ts";
import type { SeasonState } from "./season.ts";

// Week records are the bulk of what a season stores, so only the last few seasons keep theirs
const KEPT_SEASONS = 4;

export type CloseOptions = { keptSeasons?: number };

const closeStateOf = ({ input, sim }: SeasonState) => ({
	season: input.season,
	teams: input.teams,
	players: input.players,
	sim,
});

const stageClose = (doc: CollegeSeason, state: SeasonState, rng: Rng) => {
	const { awards, players, teams } = planClose(
		doc,
		closeStateOf(state),
		(row) => rateSync(row, rng),
	);
	players.forEach(({ pid, patch }) => stagePatch(pid, patch));
	teams.forEach((team) => stageRecord("collegeTeams", team));
	stageRecord("collegeSeasons", { ...doc, closed: true, awards });
};

const assertRevealed = (doc: CollegeSeason, season: number) => {
	if ((doc.revealedWeek ?? 0) < SEASON_WEEKS) {
		throw new Error(
			`College season ${season} cannot be closed before its last week is revealed`,
		);
	}
};

const dropWeeks = (season: number) => {
	for (let week = 1; week <= SEASON_WEEKS; week++) {
		stageRecordDelete("collegeWeeks", [season, week]);
	}
};

// For a caller that holds the run. The old weeks go in the same step as the close, so a save holds both or neither.
const closeSeasonIn = async (
	run: Run,
	season: number,
	{ keptSeasons = KEPT_SEASONS }: CloseOptions = {},
) => {
	const doc = await seasonDoc(season);
	if (doc.closed) {
		return false;
	}
	assertRevealed(doc, season);
	const state = await revealedSeason(season);
	if (run.discarded()) {
		return false;
	}
	// Rating a player after a lasting loss draws, so the close has a stream of its own
	const seed = deriveSeed(state.input.leagueSeed, season, CollegeStream.close);
	withSeededStream(seed, (rng) => stageClose(doc, state, rng));
	dropWeeks(season - keptSeasons);
	dropLive();
	return true;
};

// Reveals what is left of the season and closes it, with a pause after each week for other work of the worker. Says whether it got to the end, since a discard stops it.
export const playOut = async (
	run: Run,
	season: number,
	options: CloseOptions = {},
) => {
	let week = await revealWeekIn(run, season);
	while (week !== undefined) {
		await breathe();
		week = await revealWeekIn(run, season);
	}
	if (run.discarded()) {
		return false;
	}
	await closeSeasonIn(run, season, options);
	return !run.discarded();
};

// Writes the season to the players and programs: season rows, injuries and their lasting losses, awards and a line of history. Says whether it did, since a closed season is left alone.
/** @internal tests close a whole season in one call, production plays it out through playOut */
export const closeSeason = (season: number): Promise<boolean> =>
	exclusiveRun((run) => closeSeasonIn(run, season));
