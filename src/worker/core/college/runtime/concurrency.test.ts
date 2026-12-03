import { afterAll, assert, beforeAll, beforeEach, test, vi } from "vitest";
import type { Player } from "../../../../common/types/player.ts";
import { makeCollegeRow } from "../../../../test/collegeFixtures.ts";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import { COLLEGE_STORE_NAMES } from "../../../../common/storeDefs.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { loadNames } from "../../../util/loadNames.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import {
	commitPending,
	discardPending,
	forEachCollegePlayer,
	readRecord,
	stagePlayers,
	stageRecord,
} from "../io/db.ts";
import { runOffseason, runOffseasonUntil } from "./offseason.ts";
import { ROSTER_SIZE, withSeededStream } from "@fne/college";
import { createPrograms } from "../ports/programs.ts";
import { buildWorld, warmupTarget } from "./world.ts";

const LID = 7815;
const TEAMS = 8;
const FIRST = 2020;
const LEAGUE_SEED = 4711;
const STEADY_YEARS = 8;
const BUILDS_TIMEOUT = 120_000;
const FULL = Array.from({ length: TEAMS }, () => ROSTER_SIZE);

const players = async () => {
	const rows: Player[] = [];
	await forEachCollegePlayer((batch) => {
		rows.push(...batch);
	});
	return rows;
};

const rosterSizes = (rows: Player[]) =>
	Array.from(
		{ length: TEAMS },
		(_, ctid) => rows.filter((p) => p.collegeCareer!.ctid === ctid).length,
	);

const clear = async () => {
	discardPending();
	await idb.league.clear("players");
	await Promise.all(
		COLLEGE_STORE_NAMES.map((store) => idb.league.clear(store)),
	);
};

const seedTeams = async () => {
	await clear();
	const teams = withSeededStream(LEAGUE_SEED, (rng) =>
		createPrograms(rng, FIRST, local.playerBioInfo!, PROGRAMS.slice(0, TEAMS)),
	);
	teams.forEach((team) => stageRecord("collegeTeams", team));
	await commitPending();
};

const dump = async () => ({
	players: await idb.league.getAll("players"),
	stores: await Promise.all(
		COLLEGE_STORE_NAMES.map((store) => idb.league.getAll(store)),
	),
});

const INDEX_READS = ["getAllKeysFromIndex", "getAllFromIndex"] as const;

// Starts a save at the moment the next read of the players index is sent, which is inside the read of a step
const saveDuringNextRead = () => {
	const state: { save?: Promise<void> } = {};
	for (const method of INDEX_READS) {
		const real = idb.league[method].bind(idb.league) as (
			...args: unknown[]
		) => Promise<never>;
		vi.spyOn(idb.league, method).mockImplementationOnce((...args) => {
			const result = real(...args);
			state.save ??= commitPending();
			return result;
		});
	}
	return state;
};

const raceWithSave = async (run: () => Promise<unknown>) => {
	const state = saveDuringNextRead();
	await run();
	vi.restoreAllMocks();
	assert.isDefined(state.save, "the step read the players index");
	await state.save;
};

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
});

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

beforeEach(seedTeams);

test("a read that races a save sees every player once", async () => {
	await stagePlayers(Array.from({ length: 5 }, () => makeCollegeRow(2016)));
	await commitPending();
	await stagePlayers([makeCollegeRow(2016), makeCollegeRow(2016)]);

	const [seen] = await Promise.all([players(), commitPending()]);

	assert.strictEqual(seen.length, 7);
	assert.strictEqual(new Set(seen.map((p) => p.pid)).size, 7);
});

test("a save that lands during the recruit step leaves full rosters", async () => {
	await runOffseason(FIRST, { rosterTarget: warmupTarget(1) });
	await commitPending();
	await runOffseason(FIRST + 1, { rosterTarget: warmupTarget(2) });
	await runOffseason(FIRST + 2, { rosterTarget: warmupTarget(3) });
	await runOffseasonUntil(FIRST + 3, 3);

	await raceWithSave(() => runOffseasonUntil(FIRST + 3, 4));

	assert.deepStrictEqual(rosterSizes(await players()), FULL);
});

test("a save that lands during the depth step leaves a complete roster record", async () => {
	for (let year = 1; year <= STEADY_YEARS; year++) {
		await runOffseason(FIRST + year - 1, { rosterTarget: warmupTarget(year) });
	}
	await commitPending();
	const season = FIRST + STEADY_YEARS;
	await runOffseasonUntil(season, 4);

	await raceWithSave(() => runOffseasonUntil(season, 5));

	const record = (await readRecord("collegeRosters", season + 1))!;
	assert.strictEqual(record.pid.length, TEAMS * ROSTER_SIZE);
});

test("two overlapping runs of one offseason do the work once", async () => {
	await Promise.all([runOffseason(FIRST), runOffseason(FIRST)]);
	assert.deepStrictEqual(rosterSizes(await players()), FULL);
});

test("a discard stops a running offseason before it stages anything", async () => {
	await runOffseason(FIRST);
	await commitPending();
	const season = FIRST + 1;
	await runOffseasonUntil(season, 2);

	const run = runOffseasonUntil(season, 3);
	discardPending();

	assert.isFalse(await run);
	assert.isUndefined(await readRecord("collegeSeasons", season));
	await commitPending();
	assert.isUndefined(await idb.league.get("collegeSeasons", season));
});

test("a run that finishes reports it", async () => {
	assert.isTrue(await runOffseason(FIRST));
});

test(
	"two overlapping builds give the world one build gives",
	async () => {
		const start = FIRST + 13;
		const seeds = PROGRAMS.slice(0, TEAMS);
		await clear();
		await buildWorld(start, seeds);
		await commitPending();
		const single = await dump();

		await clear();
		await Promise.all([buildWorld(start, seeds), buildWorld(start, seeds)]);
		await commitPending();

		assert.deepStrictEqual(await dump(), single);
	},
	BUILDS_TIMEOUT,
);

test(
	"a discard stops a build",
	async () => {
		await clear();
		const build = buildWorld(FIRST + 13, PROGRAMS.slice(0, TEAMS));
		discardPending();

		assert.isFalse(await build);
		await commitPending();
		assert.deepStrictEqual(await idb.league.getAll("players"), []);
		assert.deepStrictEqual(await idb.league.getAll("collegeTeams"), []);
	},
	BUILDS_TIMEOUT,
);
