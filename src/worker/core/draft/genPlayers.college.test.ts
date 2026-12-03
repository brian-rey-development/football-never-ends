import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import type { PlayerWithoutKey } from "../../../common/types/player.ts";
import { closeFakeLeague, openFakeLeague } from "../../../test/fakeLeague.ts";
import { resetCache } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import { loadNames } from "../../util/loadNames.ts";
import { PROGRAMS } from "../../../common/collegePrograms.ts";
import {
	commitPending,
	discardPending,
	stageRecord,
} from "../college/io/db.ts";
import { createPrograms } from "../college/ports/programs.ts";
import { withSeededStream } from "@fne/college";
import addDraftProspects from "../league/create/addDraftProspects.ts";
import { moveToSmallSchools } from "../college/draft/collegeClass.ts";
import genPlayers from "./genPlayers.ts";
import { basePoolSize } from "../college/draft/poolSize.ts";
import { SMALL_SCHOOLS } from "../college/draft/smallSchools.ts";
import develop from "../player/develop.ts";
import generate from "../player/generate.ts";

const LID = 7835;
const SEASON = 2027;
const LEAGUE_SEED = 434;
const PRO_TEAMS = 4;
const ALREADY_THERE = 5;
const PROSPECT_AGE = 21;
const TIMEOUT = 60_000;
const SMALL_SCHOOL = "Nowhere State";
const SCHOOL_SAMPLE = 60;

const at = (season: number, phase: Phase) => {
	g.setWithoutSavingToDB("season", season);
	g.setWithoutSavingToDB("phase", phase);
};

const prospectsOf = async (year: number) =>
	(
		await idb.cache.players.indexGetAll("playersByTid", PLAYER.UNDRAFTED)
	).filter((p) => p.draft.year === year);

const addProspects = async (count: number) => {
	for (let i = 0; i < count; i++) {
		const p = generate(PLAYER.UNDRAFTED, PROSPECT_AGE, SEASON, false);
		develop(p, 0);
		await idb.cache.players.add(p);
	}
};

const simulated = () =>
	new Set(
		PROGRAMS.flatMap((seed) => [seed.name, seed.weightName ?? seed.name]),
	);

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	const teams = withSeededStream(LEAGUE_SEED, (rng) =>
		createPrograms(rng, SEASON, local.playerBioInfo!, PROGRAMS),
	);
	teams.forEach((team) => stageRecord("collegeTeams", team));
	await commitPending();
}, TIMEOUT);

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

beforeEach(async () => {
	await resetCache({});
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	g.setWithoutSavingToDB("collegeLeague", true);
	g.setWithoutSavingToDB("numActiveTeams", PRO_TEAMS);
	at(SEASON, PHASE.REGULAR_SEASON);
});

test("with the college league on no class is generated while its college season is still to end", async () => {
	for (const year of [SEASON, SEASON + 1, SEASON + 3]) {
		await genPlayers(year);
		assert.lengthOf(await prospectsOf(year), 0);
	}
});

test("after the draft the next class is still left to the college league", async () => {
	at(SEASON, PHASE.RESIGN_PLAYERS);
	await genPlayers(SEASON + 1);
	assert.lengthOf(await prospectsOf(SEASON + 1), 0);
});

test(
	"once the college season is over the class is filled to its size",
	async () => {
		at(SEASON, PHASE.DRAFT_LOTTERY);
		await addProspects(ALREADY_THERE);
		await genPlayers(SEASON);
		assert.lengthOf(await prospectsOf(SEASON), basePoolSize());
	},
	TIMEOUT,
);

test(
	"the prospects that fill a class come from schools outside the simulated programs",
	async () => {
		at(SEASON, PHASE.DRAFT_LOTTERY);
		await genPlayers(SEASON);
		const names = simulated();
		const filled = await prospectsOf(SEASON);
		assert.lengthOf(filled, basePoolSize());
		assert.isFalse(filled.some((p) => names.has(p.college)));
		assert.isTrue(filled.every((p) => p.collegeCareer === undefined));
	},
	TIMEOUT,
);

test("a generated prospect of a simulated program gets a real small school and never an empty name", async () => {
	const [program] = PROGRAMS;
	const rows = [
		{ college: program!.name },
		{ college: SMALL_SCHOOL },
		{ college: "" },
	] as PlayerWithoutKey[];
	await moveToSmallSchools(rows);
	assert.include(SMALL_SCHOOLS, rows[0]!.college);
	assert.isFalse(simulated().has(rows[0]!.college));
	assert.strictEqual(rows[1]!.college, SMALL_SCHOOL);
});

test("a generated prospect with no college keeps none", async () => {
	const rows = [{ college: "" }] as PlayerWithoutKey[];
	await moveToSmallSchools(rows);
	assert.strictEqual(rows[0]!.college, "");
});

test("every prospect moved to a small school gets a name from the list", async () => {
	const rows = Array.from({ length: SCHOOL_SAMPLE }, () => ({
		college: PROGRAMS[0]!.name,
	})) as PlayerWithoutKey[];
	await moveToSmallSchools(rows);
	assert.isTrue(rows.every((row) => SMALL_SCHOOLS.includes(row.college)));
	assert.isAbove(new Set(rows.map((row) => row.college)).size, 1);
});

test("no small school is the name of a simulated program", () => {
	const names = simulated();
	assert.deepStrictEqual(
		SMALL_SCHOOLS.filter((school) => names.has(school)),
		[],
	);
});

test(
	"with the college league off a future class is generated as before",
	async () => {
		g.setWithoutSavingToDB("collegeLeague", false);
		await genPlayers(SEASON + 1);
		assert.lengthOf(await prospectsOf(SEASON + 1), basePoolSize());
	},
	TIMEOUT,
);

test("a new league with the college league on starts with no generated class", async () => {
	at(SEASON, PHASE.PRESEASON);
	const players: PlayerWithoutKey[] = [];
	await addDraftProspects({ players });
	assert.lengthOf(players, 0);
});

test(
	"a new league that starts after the college season gets this draft's class from the generator",
	async () => {
		at(SEASON, PHASE.DRAFT_LOTTERY);
		const players: PlayerWithoutKey[] = [];
		await addDraftProspects({ players });
		assert.lengthOf(players, basePoolSize());
		assert.isTrue(players.every((p) => p.draft.year === SEASON));
	},
	TIMEOUT,
);
