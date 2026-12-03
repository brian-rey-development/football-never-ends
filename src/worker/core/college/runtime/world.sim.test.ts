import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import { POSITIONS } from "@fne/football";
import type { Player } from "../../../../common/types/player.ts";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import { COLLEGE_STORE_NAMES } from "../../../../common/storeDefs.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { loadNames } from "../../../util/loadNames.ts";
import college from "../index.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import {
	commitPending,
	discardPending,
	forEachCollegePlayer,
	readRecord,
} from "../io/db.ts";
import { OFFSEASON_STEPS } from "./offseason.ts";
import {
	PLAN_POSITIONS,
	POSITION_PLAN,
	ROSTER_SIZE,
	SEASON_WEEKS,
} from "@fne/college";
import { revealAll, revealThrough } from "./reveal.ts";
import {
	buildWorld,
	PLAYED_WARMUP_SEASONS,
	WARMUP_OFFSEASONS,
	warmupTarget,
} from "./world.ts";

const LID = 7813;
const START = 2026;
const LEAGUE_SEED = 815;
const SEEDS = PROGRAMS.slice(0, 8);
const KICKER = POSITIONS.indexOf("K");
const FIRST_PLAYED = START - PLAYED_WARMUP_SEASONS;
const UNPLAYED_YEARS = WARMUP_OFFSEASONS - PLAYED_WARMUP_SEASONS;
const PLAYED = Array.from(
	{ length: PLAYED_WARMUP_SEASONS },
	(_, i) => FIRST_PLAYED + i,
);
const FRESHMAN = 1;
const SENIOR = 4;
const MOST_SENIORS = 0.9;
// A build plays four seasons, and these tests build several worlds
const BUILDS_TIMEOUT = 120_000;

type Dump = Awaited<ReturnType<typeof dump>>;

const dump = async () => ({
	players: await idb.league.getAll("players"),
	stores: await Promise.all(
		COLLEGE_STORE_NAMES.map((store) => idb.league.getAll(store)),
	),
});

const clear = async () => {
	discardPending();
	await idb.league.clear("players");
	await Promise.all(
		COLLEGE_STORE_NAMES.map((store) => idb.league.clear(store)),
	);
};

const build = async (seed: number) => {
	await clear();
	g.setWithoutSavingToDB("scoutingSeed", seed);
	await buildWorld(START, SEEDS);
	await commitPending();
	return dump();
};

const players = async () => {
	const rows: Player[] = [];
	await forEachCollegePlayer((batch) => {
		rows.push(...batch);
	});
	return rows;
};

let world: Dump;

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	world = await build(LEAGUE_SEED);
}, BUILDS_TIMEOUT);

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

beforeEach(() => {
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
});

test("a new world opens a quarter of every roster in each of its first four years", () => {
	for (let ctid = 0; ctid < SEEDS.length; ctid++) {
		for (const pos of PLAN_POSITIONS) {
			const byYear = [1, 2, 3, 4].map((year) => warmupTarget(year)(ctid, pos));
			assert.strictEqual(byYear[3], POSITION_PLAN[pos]);
			assert.deepStrictEqual(
				byYear,
				[...byYear].sort((a, b) => a - b),
			);
			assert.strictEqual(warmupTarget(9)(ctid, pos), POSITION_PLAN[pos]);
		}
	}
	const firstYear = PLAN_POSITIONS.reduce(
		(sum, pos) => sum + warmupTarget(1)(0, pos),
		0,
	);
	assert.closeTo(firstYear, ROSTER_SIZE / 4, 3);
});

test("the built world has full rosters on the position plan", async () => {
	const rows = await players();
	for (let ctid = 0; ctid < SEEDS.length; ctid++) {
		const roster = rows.filter((p) => p.collegeCareer!.ctid === ctid);
		assert.strictEqual(roster.length, ROSTER_SIZE);
		for (const pos of PLAN_POSITIONS) {
			const count = roster.filter((p) => p.ratings.at(-1)!.pos === pos).length;
			assert.strictEqual(count, POSITION_PLAN[pos], `${ctid} ${pos}`);
		}
	}
});

test("every class year from freshman to redshirt senior is on campus", async () => {
	const roster = (await readRecord("collegeRosters", START))!;
	assert.sameMembers([...new Set(roster.classYear)], [1, 2, 3, 4, 5]);
	assert.strictEqual(roster.pid.length, SEEDS.length * ROSTER_SIZE);
});

test("kickers are not all in the same class", async () => {
	const roster = (await readRecord("collegeRosters", START))!;
	const years = [...roster.classYear].filter(
		(_, i) => roster.pos[i] === KICKER,
	);
	assert.strictEqual(years.length, SEEDS.length);
	assert.isAbove(new Set(years).size, 1);
});

test("players carry a rating for every season since they arrived", async () => {
	for (const p of await players()) {
		const seasons = p.ratings.map((row) => row.season);
		const { intakeSeason } = p.collegeCareer!;
		assert.deepStrictEqual(
			seasons,
			Array.from(
				{ length: START - intakeSeason + 1 },
				(_, i) => intakeSeason + i,
			),
		);
	}
});

test("the offseason before the first season is marked finished", async () => {
	assert.strictEqual(
		(await readRecord("collegeSeasons", START - 1))?.offseasonStep,
		OFFSEASON_STEPS.length,
	);
	assert.isUndefined(await readRecord("collegeSeasons", START));
	assert.isDefined(
		await readRecord("collegeSeasons", START - WARMUP_OFFSEASONS),
	);
});

test(
	"the same league seed builds the same world, and another seed another",
	async () => {
		assert.deepStrictEqual(await build(LEAGUE_SEED), world);
		assert.notDeepEqual((await build(LEAGUE_SEED + 1)).players, world.players);
		await build(LEAGUE_SEED);
	},
	BUILDS_TIMEOUT,
);

test("building a finished world again changes nothing", async () => {
	await buildWorld(START, SEEDS);
	await commitPending();
	assert.deepStrictEqual(await dump(), world);
});

test(
	"a build cut short by a reload is finished the same way",
	async () => {
		for (const years of [0, 1, 4, 7, 10, 12]) {
			await clear();
			await buildWorld(START, SEEDS, years);
			await commitPending();
			discardPending();
			await buildWorld(START, SEEDS);
			await commitPending();
			assert.deepStrictEqual(await dump(), world, `after ${years} years`);
		}
	},
	BUILDS_TIMEOUT,
);

test("the service gives the programs and a season's roster", async () => {
	const teams = await college.service.getTeams();
	assert.deepStrictEqual(
		teams.map((team) => team.name),
		SEEDS.map((seed) => seed.name),
	);
	assert.strictEqual((await college.service.getRoster(START))?.season, START);
	assert.isUndefined(await college.service.getRoster(START + 1));
});

test("the last four warm-up seasons were played and closed", async () => {
	for (const season of PLAYED) {
		const doc = (await readRecord("collegeSeasons", season))!;
		assert.strictEqual(doc.revealedWeek, SEASON_WEEKS, `${season}`);
		assert.isTrue(doc.closed);
		assert.isDefined(doc.postseason?.champion);
		assert.isAbove(doc.awards!.length, 0);
	}
	const before = (await readRecord("collegeSeasons", FIRST_PLAYED - 1))!;
	assert.isUndefined(before.revealedWeek);
});

test("every program has a line of history for each played season", async () => {
	const teams = await college.service.getTeams();
	assert.strictEqual(teams.length, SEEDS.length);
	for (const team of teams) {
		assert.deepStrictEqual(
			team.history.map((line) => line.season),
			PLAYED,
		);
	}
});

test("no week of a warm-up season is stored", async () => {
	assert.strictEqual(await idb.league.count("collegeWeeks"), 0);
});

test("a freshman has no season row, and nobody has more rows than seasons played on campus", async () => {
	const roster = (await readRecord("collegeRosters", START))!;
	const classOf = new Map(
		[...roster.pid].map((pid, i) => [pid, roster.classYear[i]!]),
	);
	for (const p of await players()) {
		const rows = p.collegeCareer!.seasons;
		const onCampus = START - p.collegeCareer!.intakeSeason;
		assert.isAtMost(rows.length, Math.min(onCampus, PLAYED_WARMUP_SEASONS));
		if (classOf.get(p.pid) === FRESHMAN) {
			assert.deepStrictEqual(rows, []);
		}
	}
});

test("most seniors arrive with college seasons behind them", async () => {
	const roster = (await readRecord("collegeRosters", START))!;
	const seniors = new Set(
		[...roster.pid].filter((_, i) => roster.classYear[i]! >= SENIOR),
	);
	const rows = (await players()).filter((p) => seniors.has(p.pid));
	const played = rows.filter((p) => p.collegeCareer!.seasons.length > 0);
	assert.isAbove(played.length / rows.length, MOST_SENIORS);
});

test(
	"a build cut short inside a played season is finished the same way",
	async () => {
		const cuts = [
			() => revealThrough(FIRST_PLAYED, 7),
			() => revealAll(FIRST_PLAYED),
		];
		for (const [i, cut] of cuts.entries()) {
			await clear();
			await buildWorld(START, SEEDS, UNPLAYED_YEARS);
			await cut();
			await commitPending();
			discardPending();
			await buildWorld(START, SEEDS);
			await commitPending();
			assert.deepStrictEqual(await dump(), world, `cut ${i}`);
		}
	},
	BUILDS_TIMEOUT,
);
