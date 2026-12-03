import {
	afterAll,
	afterEach,
	assert,
	beforeAll,
	beforeEach,
	test,
	vi,
} from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type { DraftPick } from "../../../../common/types/draft.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import { resetCache } from "../../../../test/helpers.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { loadNames } from "../../../util/loadNames.ts";
import { basePoolSize } from "../draft/poolSize.ts";
import getPickValues from "../../trade/getPickValues.ts";
import { settled } from "../runtime/calendar.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import * as db from "./db.ts";
import { commitPending, discardPending } from "./db.ts";
import { projectedValues, warmProjection } from "./projection.ts";
import { buildWorld } from "../runtime/world.ts";

const LID = 7836;
const SEASON = 2027;
const LEAGUE_SEED = 435;
const SEEDS = PROGRAMS.slice(0, 8);
const PRO_TEAMS = 4;
const YEARS = [SEASON, SEASON + 1, SEASON + 2];
const TIMEOUT = 120_000;

const at = (season: number, phase: Phase) => {
	g.setWithoutSavingToDB("season", season);
	g.setWithoutSavingToDB("phase", phase);
};

const freshLeague = async () => {
	await resetCache({});
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	g.setWithoutSavingToDB("collegeLeague", true);
	g.setWithoutSavingToDB("numActiveTeams", PRO_TEAMS);
	at(SEASON, PHASE.REGULAR_SEASON);
};

const addPicks = async (seasons: number[]) => {
	for (const season of seasons) {
		const pick = { tid: 0, originalTid: 0, round: 1, pick: 0, season };
		await idb.cache.draftPicks.add(pick as DraftPick);
	}
};

const falls = (values: number[]) =>
	values.every((value, i) => i === 0 || value <= values[i - 1]!);

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	await freshLeague();
	await buildWorld(SEASON, SEEDS);
	await commitPending();
}, TIMEOUT);

afterAll(async () => {
	await settled();
	discardPending();
	closeFakeLeague();
});

beforeEach(freshLeague);

afterEach(() => {
	vi.restoreAllMocks();
});

// Nothing is staged in these tests, so this only makes what was projected before stale
const forget = discardPending;

test("three classes are projected from one reading of the college players", async () => {
	forget();
	const read = vi.spyOn(db, "forEachCollegePlayer");
	const projected = await projectedValues(YEARS);
	assert.strictEqual(projected.size, YEARS.length);
	assert.lengthOf(read.mock.calls, 1);
});

test("classes projected ahead are answered without reading a college player", async () => {
	forget();
	await warmProjection(SEASON);
	const read = vi.spyOn(db, "forEachCollegePlayer");
	const projected = await projectedValues(YEARS);
	assert.strictEqual(projected.size, YEARS.length);
	assert.lengthOf(read.mock.calls, 0);
});

test("projecting ahead with the setting off reads nothing", async () => {
	forget();
	g.setWithoutSavingToDB("collegeLeague", false);
	const read = vi.spyOn(db, "forEachCollegePlayer");
	await warmProjection(SEASON);
	assert.lengthOf(read.mock.calls, 0);
});

test("each of the next three drafts has a projected class of pool size, best first", async () => {
	const projected = await projectedValues(YEARS);
	assert.sameMembers([...projected.keys()], YEARS);
	for (const values of projected.values()) {
		assert.isAbove(values.length, 0);
		assert.isAtMost(values.length, basePoolSize());
		assert.isTrue(falls(values));
	}
	assert.lengthOf(projected.get(SEASON)!, basePoolSize());
});

test("a class that is already over or beyond anyone's eligibility is not projected", async () => {
	const projected = await projectedValues([SEASON - 1, SEASON + 9]);
	assert.strictEqual(projected.size, 0);
});

test("the projection is worked out once for a season", async () => {
	const first = await projectedValues(YEARS);
	const second = await projectedValues(YEARS);
	assert.strictEqual(second.get(SEASON), first.get(SEASON));
});

test("with the setting off nothing is projected", async () => {
	g.setWithoutSavingToDB("collegeLeague", false);
	assert.strictEqual((await projectedValues(YEARS)).size, 0);
});

test("a season with no rosters yet is not projected", async () => {
	at(SEASON + 5, PHASE.REGULAR_SEASON);
	assert.strictEqual((await projectedValues([SEASON + 5])).size, 0);
});

test("pick values of a league with no prospects yet come from the projected classes", async () => {
	await addPicks(YEARS);
	const values = await getPickValues();
	for (const year of YEARS) {
		assert.isAbove(values[year]!.length, 0);
	}
	assert.isAbove(values.default.length, 0);
	assert.isAbove(values.default[0]!, values.default.at(-1)!);
});

test("with the setting off a league with no prospects has no pick values, as before", async () => {
	g.setWithoutSavingToDB("collegeLeague", false);
	await addPicks(YEARS);
	const values = await getPickValues();
	assert.deepStrictEqual(values.default, []);
	assert.isUndefined(values[SEASON]);
});

test("a warm-up that a discard cuts short keeps nothing for the league that follows", async () => {
	forget();
	const warming = warmProjection(SEASON);
	discardPending();
	await warming;
	const read = vi.spyOn(db, "forEachCollegePlayer");
	const projected = await projectedValues(YEARS);
	assert.strictEqual(projected.size, YEARS.length);
	assert.lengthOf(read.mock.calls, 1);
});

test("a warm-up that a discard cuts short stops after the class it was working on", async () => {
	forget();
	const read = vi.spyOn(db, "forEachCollegePlayer");
	const warming = warmProjection(SEASON);
	discardPending();
	await warming;
	assert.lengthOf(read.mock.calls, 1);
});
