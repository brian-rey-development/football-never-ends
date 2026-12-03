import { afterAll, assert, beforeAll, test } from "vitest";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { loadNames } from "../../../util/loadNames.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import { commitPending, discardPending } from "./db.ts";
import { slimInput } from "./portableInput.ts";
import {
	SEASON_WEEKS,
	type SeasonSim,
	foldWeek,
	encodeWeek,
} from "@fne/college";
import {
	loadSeasonInput,
	openSeason,
	type SeasonInput,
	simulateSeason,
} from "../runtime/season.ts";
import { buildWorld } from "../runtime/world.ts";

const LID = 7843;
const SEASON = 2026;
const LEAGUE_SEED = 817;
const SEEDS = PROGRAMS.slice(0, 8);
const MAX_SHARE_OF_FULL = 0.25;

let input: SeasonInput;
let full: SeasonSim;

const encoded = (sim: SeasonSim) =>
	sim.weeks.map((week) => encodeWeek(SEASON, week));

const bytes = (value: unknown) => JSON.stringify(value).length;

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	await buildWorld(SEASON, SEEDS);
	await commitPending();
	input = await loadSeasonInput(SEASON);
	full = simulateSeason(input);
});

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

test("a season played from the slim input is the season played from the rows", () => {
	const slim = simulateSeason(slimInput(input));
	assert.lengthOf(slim.weeks, SEASON_WEEKS);
	assert.deepStrictEqual(encoded(slim), encoded(full));
});

test("the slim input survives a structured clone and plays the same season", () => {
	const copy = structuredClone(slimInput(input));
	assert.deepStrictEqual(encoded(simulateSeason(copy)), encoded(full));
});

test("the slim input is a fraction of the rows it was made from", () => {
	assert.isBelow(bytes(slimInput(input)), bytes(input) * MAX_SHARE_OF_FULL);
});

test("making the slim input does not change a row", () => {
	const before = structuredClone(input);
	slimInput(input);
	assert.deepStrictEqual(input, before);
});

test("a state that folds the weeks of another run stands where that run stood", () => {
	const state = openSeason(input);
	full.weeks.forEach((week) => foldWeek(state, week));
	assert.strictEqual(state.nextWeek, SEASON_WEEKS + 1);
	assert.deepStrictEqual(state.sim.totals, full.totals);
	assert.deepStrictEqual(state.sim.records, full.records);
	assert.deepStrictEqual(state.active, full.weeks.at(-1)!.active);
});
