import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import type { Phase } from "../../../common/types/phase.ts";
import { closeFakeLeague, openFakeLeague } from "../../../test/fakeLeague.ts";
import { resetCache } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import local from "../../util/local.ts";
import { loadNames } from "../../util/loadNames.ts";
import { basePoolSize } from "../college/draft/poolSize.ts";
import {
	firstYearOwed,
	lastYearOwed,
	restoreGeneratedClasses,
} from "./restoreGeneratedClasses.ts";
import develop from "../player/develop.ts";
import generate from "../player/generate.ts";

const LID = 7842;
const SEASON = 2031;
const PRO_TEAMS = 4;
const ALREADY_THERE = 6;
const PROSPECT_AGE = 21;
const TIMEOUT = 60_000;

const classSizes = async () => {
	const prospects = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.UNDRAFTED,
	);
	const sizes = new Map<number, number>();
	for (const p of prospects) {
		sizes.set(p.draft.year, (sizes.get(p.draft.year) ?? 0) + 1);
	}
	return Object.fromEntries(sizes);
};

const addProspects = async (count: number, year: number) => {
	for (let i = 0; i < count; i++) {
		const p = generate(PLAYER.UNDRAFTED, PROSPECT_AGE, year, false);
		develop(p, 0);
		await idb.cache.players.add(p);
	}
};

const leagueAt = (phase: Phase, collegeLeague = false) => {
	g.setWithoutSavingToDB("collegeLeague", collegeLeague);
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("phase", phase);
};

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
});

afterAll(closeFakeLeague);

beforeEach(async () => {
	await resetCache({});
	g.setWithoutSavingToDB("numActiveTeams", PRO_TEAMS);
});

test(
	"a league that turned the college league off gets the classes it was supplying",
	async () => {
		leagueAt(PHASE.REGULAR_SEASON);
		await restoreGeneratedClasses();
		const full = basePoolSize();
		assert.deepStrictEqual(await classSizes(), {
			[SEASON]: full,
			[SEASON + 1]: full,
			[SEASON + 2]: full,
		});
	},
	TIMEOUT,
);

test(
	"a class that already holds prospects is filled up around them",
	async () => {
		leagueAt(PHASE.REGULAR_SEASON);
		await addProspects(ALREADY_THERE, SEASON);
		await restoreGeneratedClasses();
		assert.strictEqual((await classSizes())[SEASON], basePoolSize());
	},
	TIMEOUT,
);

test(
	"after the draft the class that was drafted is left alone",
	async () => {
		leagueAt(PHASE.AFTER_DRAFT);
		await restoreGeneratedClasses();
		assert.deepStrictEqual(Object.keys(await classSizes()), [
			String(SEASON + 1),
			String(SEASON + 2),
		]);
	},
	TIMEOUT,
);

test(
	"once the next class was due there are three classes ahead",
	async () => {
		leagueAt(PHASE.RESIGN_PLAYERS);
		await restoreGeneratedClasses();
		assert.deepStrictEqual(Object.keys(await classSizes()), [
			String(SEASON + 1),
			String(SEASON + 2),
			String(SEASON + 3),
		]);
	},
	TIMEOUT,
);

test("with the college league on nothing is generated", async () => {
	leagueAt(PHASE.REGULAR_SEASON, true);
	await restoreGeneratedClasses();
	assert.deepStrictEqual(await classSizes(), {});
});

test("an expansion draft held after the draft counts as the phase it interrupted", () => {
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("phase", PHASE.EXPANSION_DRAFT);
	g.setWithoutSavingToDB("nextPhase", PHASE.RESIGN_PLAYERS);

	assert.strictEqual(firstYearOwed(), SEASON + 1);
	assert.strictEqual(lastYearOwed(), SEASON + 3);
	g.setWithoutSavingToDB("nextPhase", undefined);
});
