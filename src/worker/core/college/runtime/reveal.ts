import type { CollegeSeason, CollegeWeek } from "@fne/college";
import { dropAhead, hasChannel, playAhead, takeAhead } from "./ahead.ts";
import {
	toPerson,
	SEASON_WEEKS,
	type WeekResult,
	foldWeek,
	seenThrough,
	decodeWeek,
	encodeWeek,
	type Person,
} from "@fne/college";
import { readRecord, seasonDoc, stageRecord } from "../io/db.ts";
import * as pending from "../io/pending.ts";
import { breathe, exclusiveRun, type Run } from "./runs.ts";
import {
	playNextWeek,
	readSeasonInput,
	resumeSeason,
	type SeasonState,
} from "./season.ts";
import { warmDraftEstimates } from "./warmDraft.ts";
// The season being played, kept between weeks so a week costs its games and not a reload of every row. What it holds past the stored weeks exists only as staged records, so it is dropped with them.
type Live = {
	season: number;
	epoch: number;
	state: SeasonState;
	people: ReadonlyMap<number, Person>;
	// The playoff field, which the results through the title games fix for good
	seeds?: number[];
};

let live: Live | undefined;

/** @internal test reset of module state */
export const resetReveal = () => {
	live = undefined;
};

const storedWeeks = async (season: number, revealed: number) => {
	const weeks: WeekResult[] = [];
	for (let week = 1; week <= revealed; week++) {
		const record = await readRecord("collegeWeeks", [season, week]);
		if (!record) {
			throw new Error(`Week ${week} of college season ${season} is missing`);
		}
		weeks.push(decodeWeek(record));
	}
	return weeks;
};

const isCurrent = (season: number, revealed: number) =>
	live?.season === season &&
	live.epoch === pending.epoch() &&
	live.state.nextWeek === revealed + 1;

const liveFor = async (season: number, revealed: number): Promise<Live> => {
	if (live && isCurrent(season, revealed)) {
		return live;
	}
	const epoch = pending.epoch();
	const input = await readSeasonInput(season);
	const state = resumeSeason(input, await storedWeeks(season, revealed));
	const people = new Map(input.players.map((p) => [p.pid, toPerson(p)]));
	return { season, epoch, state, people };
};

const seen = (doc: CollegeSeason, current: Live, record: CollegeWeek) => {
	const { input, sim } = current.state;
	const context = {
		teams: input.teams,
		sim,
		people: current.people,
		seeds: current.seeds,
	};
	const result = seenThrough(doc, context, record);
	current.seeds = result.seeds ?? current.seeds;
	return result.doc;
};

// The next week of the season, taken from the worker that plays ahead when it has it and played here otherwise. The two are the same week.
const nextWeekOf = (current: Live, held: WeekResult | undefined) => {
	if (held?.week !== current.state.nextWeek) {
		return playNextWeek(current.state);
	}
	foldWeek(current.state, held);
	return held;
};

// The week record and the document are staged in one synchronous step, so a save holds both or neither
const stageWeek = (
	current: Live,
	doc: CollegeSeason,
	held: WeekResult | undefined,
) => {
	const record = encodeWeek(current.season, nextWeekOf(current, held));
	stageRecord("collegeWeeks", record);
	stageRecord("collegeSeasons", seen(doc, current, record));
	return record.week;
};

// The live season of the run, with the worker asked to play the rest of it
const takeLive = async (run: Run, season: number, revealed: number) => {
	const current = await liveFor(season, revealed);
	if (run.discarded()) {
		return undefined;
	}
	live = current;
	playAhead(current.epoch, current.state);
	return current;
};

// For a caller that holds the run
export const revealWeekIn = async (
	run: Run,
	season: number,
	limit = SEASON_WEEKS,
) => {
	const doc = await seasonDoc(season);
	const revealed = doc.revealedWeek ?? 0;
	if (revealed >= Math.min(limit, SEASON_WEEKS)) {
		return undefined;
	}
	const current = await takeLive(run, season, revealed);
	const held =
		current && (await takeAhead(season, current.epoch, revealed + 1));
	if (!current || run.discarded()) {
		return undefined;
	}
	return stageWeek(current, doc, held);
};

// Builds the live season before its next week is asked for, so the worker has the weeks ready when a pro day wants one. Without a worker there is nothing to gain, and the season is built when its week is played.
export const warmSeason = (season: number) =>
	exclusiveRun(async (run) => {
		if (!hasChannel()) {
			return;
		}
		const doc = await seasonDoc(season);
		const revealed = doc.revealedWeek ?? 0;
		if (!doc.closed && revealed < SEASON_WEEKS) {
			await takeLive(run, season, revealed);
		}
	});

// Plays and stages the next week of the season, and says which it was. Nothing happens once `limit` has been revealed.
export const revealNextWeek = (season: number, limit = SEASON_WEEKS) =>
	exclusiveRun((run) => revealWeekIn(run, season, limit));

// For the day the last week of the season is revealed: the estimates the draft context will ask for are made while the pro league plays on
export const warmDraftClass = (season: number) => {
	const current = live;
	if (current?.season !== season || current.epoch !== pending.epoch()) {
		return Promise.resolve();
	}
	return warmDraftEstimates(current.state.input.players, season);
};

// A week at a time, with a pause after each for other work of the worker
export const revealThrough = async (season: number, week: number) => {
	let revealed = await revealNextWeek(season, week);
	while (revealed !== undefined) {
		await breathe();
		revealed = await revealNextWeek(season, week);
	}
};

export const revealAll = (season: number) =>
	revealThrough(season, SEASON_WEEKS);

// The rows the live season was built from are rewritten when the season is closed
export const dropLive = () => {
	live = undefined;
	dropAhead();
};

// For the code that closes a season: the played season, from memory or rebuilt from the stored weeks
export const revealedSeason = async (season: number) => {
	const doc = await seasonDoc(season);
	return (await liveFor(season, doc.revealedWeek ?? 0)).state;
};
