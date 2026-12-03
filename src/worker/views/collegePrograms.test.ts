import {
	afterAll,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
} from "vitest";
import type { CollegeTeam } from "@fne/college";
import type { UpdateEvent } from "../../common/types/updateEvents.ts";
import { closeFakeLeague, openFakeLeague } from "../../test/fakeLeague.ts";
import { resetCache } from "../../test/helpers.ts";
import {
	lineOf,
	rankingOf,
	seasonDocOf,
	standingOf,
	teamOf,
} from "../../test/fixtures/college.ts";
import college from "../core/college/index.ts";
import { PROGRAMS } from "../../common/collegePrograms.ts";
import { commitPending, discardPending } from "../core/college/io/db.ts";
import { clearWorld } from "../core/college/runtime/world.ts";
import g from "../util/g.ts";
import local from "../util/local.ts";
import { loadNames } from "../util/loadNames.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../test/timeouts.ts";
import collegePrograms, {
	prestigeStars,
	shapeProgramList,
	shapeProgramRows,
	type ProgramsData,
} from "./collegePrograms.ts";

const LID = 7871;
const SEASON = 2027;
const LEAGUE_SEED = 932;
const SEEDS = PROGRAMS.slice(0, 8);
const LAST_FIVE = 5;

describe("program rows", () => {
	const history = [
		lineOf(2020, 5, 7),
		lineOf(2021, 6, 6),
		lineOf(2022, 7, 5, { title: "conference" }),
		lineOf(2023, 12, 1, { title: "national", conferenceTitle: true }),
		lineOf(2024, 9, 4),
		lineOf(2025, 10, 3, { title: "conference" }),
		lineOf(2026, 11, 2),
	];
	const teams = [
		teamOf(0, "AAA", { history }),
		teamOf(1, "BBB", { conference: "Big West", division: "West" }),
	];
	const season = seasonDocOf({
		standings: [standingOf(0, 9, 3, 6, 2), standingOf(1, 4, 8, 2, 6)],
		rankings: [rankingOf(9, [1]), rankingOf(9, [0, 1])],
	});

	test("a row carries the identity, the record and the conference record of the season", () => {
		const row = shapeProgramRows(teams, season).find((r) => r.ctid === 0)!;
		assert.strictEqual(row.name, "School AAA");
		assert.strictEqual(row.abbrev, "AAA");
		assert.strictEqual(row.conference, "ACC");
		assert.strictEqual(row.division, "North");
		assert.deepStrictEqual(
			[row.won, row.lost, row.confWon, row.confLost],
			[9, 3, 6, 2],
		);
	});

	test("the rank is the place in the latest ranking and blank when unranked", () => {
		const rows = shapeProgramRows(
			[...teams, teamOf(2, "CCC")],
			seasonDocOf({
				...season,
				rankings: [rankingOf(9, [1]), rankingOf(9, [1, 0])],
			}),
		);
		const rankOf = (ctid: number) => rows.find((r) => r.ctid === ctid)!.rank;
		assert.strictEqual(rankOf(1), 1);
		assert.strictEqual(rankOf(0), 2);
		assert.isUndefined(rankOf(2));
	});

	test("the coach shows the season he started and the scheme its family name", () => {
		const row = shapeProgramRows(teams, season)[0]!;
		assert.strictEqual(row.coach, "Owen Miller");
		assert.strictEqual(row.coachSince, 2025);
		assert.strictEqual(row.scheme, "Air raid");
	});

	test("a season already closed lists the coach who led it and not the one hired for the next", () => {
		const hired = teamOf(0, "AAA", {
			regime: {
				coach: "Pat Newcomer",
				startSeason: 2028,
				family: "spread",
			} as CollegeTeam["regime"],
			history: [lineOf(2025, 10, 3), lineOf(2026, 11, 2), lineOf(2027, 9, 4)],
		});
		const [row] = shapeProgramRows([hired], season);
		assert.strictEqual(row!.coach, "Owen Miller");
		assert.strictEqual(row!.coachSince, 2025);
		assert.strictEqual(row!.scheme, "");
	});

	test("the last five seasons list the most recent first", () => {
		const row = shapeProgramRows(teams, season).find((r) => r.ctid === 0)!;
		assert.lengthOf(row.lastFive, LAST_FIVE);
		assert.deepStrictEqual(
			row.lastFive.map((s) => [s.season, s.won, s.lost]),
			[
				[2026, 11, 2],
				[2025, 10, 3],
				[2024, 9, 4],
				[2023, 12, 1],
				[2022, 7, 5],
			],
		);
	});

	test("a program with a short history lists only the seasons it has", () => {
		const row = shapeProgramRows(teams, season).find((r) => r.ctid === 1)!;
		assert.deepStrictEqual(row.lastFive, []);
	});

	test("titles count the national and the conference seasons of the whole history", () => {
		const row = shapeProgramRows(teams, season).find((r) => r.ctid === 0)!;
		assert.strictEqual(row.nationalTitles, 1);
		assert.strictEqual(row.conferenceTitles, 3);
	});

	test("prestige reads as one to five stars by a program's place among all of them, with few at the top", () => {
		const PROGRAMS_IN_ALL = 130;
		const stars = (rank: number) => prestigeStars(rank, PROGRAMS_IN_ALL);

		assert.deepStrictEqual(
			[1, 10, 11, 21, 32, 33, 71, 72, 104, 105, 130].map(stars),
			[5, 5, 4, 4, 4, 3, 3, 2, 2, 1, 1],
		);
		assert.strictEqual(prestigeStars(1, 1), 5);
	});

	test("a row carries the stars of its place in prestige, and tied programs share them", () => {
		const rows = shapeProgramRows(
			[
				teamOf(0, "AAA", { prestige: 90 }),
				teamOf(1, "BBB", { prestige: 90 }),
				teamOf(2, "CCC", { prestige: 20 }),
			],
			seasonDocOf({}),
		);
		const starsOf = (abbrev: string) =>
			rows.find((row) => row.abbrev === abbrev)!.prestigeStars;

		assert.strictEqual(starsOf("AAA"), starsOf("BBB"));
		assert.isAbove(starsOf("AAA"), starsOf("CCC"));
	});

	test("prestige is sent rounded to one decimal", () => {
		const [row] = shapeProgramRows(
			[teamOf(0, "AAA", { prestige: 55.800000000000004 })],
			seasonDocOf({}),
		);
		assert.strictEqual(row!.prestige, 55.8);
	});

	test("a program with no results yet has a blank record", () => {
		const [row] = shapeProgramRows([teamOf(5, "EEE")], seasonDocOf({}));
		assert.deepStrictEqual(
			[row!.won, row!.lost, row!.confWon, row!.confLost],
			[0, 0, 0, 0],
		);
	});

	test("the default order is the ranking, then prestige, then name", () => {
		const rows = shapeProgramRows(
			[
				teamOf(0, "AAA", { prestige: 10 }),
				teamOf(1, "BBB", { prestige: 90 }),
				teamOf(2, "CCC", { prestige: 70 }),
				teamOf(3, "DDD", { prestige: 70, name: "Another School" }),
				teamOf(4, "EEE", { prestige: 95 }),
			],
			seasonDocOf({ rankings: [rankingOf(9, [0, 1])] }),
		);
		assert.deepStrictEqual(
			rows.map((r) => r.abbrev),
			["AAA", "BBB", "EEE", "DDD", "CCC"],
		);
	});
});

describe("EPA per play column", () => {
	const teams = [teamOf(0, "AAA"), teamOf(1, "BBB"), teamOf(2, "CCC")];
	const facts = (sums: Map<number, Record<string, number>>) => ({
		season: SEASON,
		week: 9,
		games: [],
		teams: sums,
		players: new Map(),
	});

	test("it is the offense's EPA over its dropbacks and designed runs", () => {
		const rows = shapeProgramRows(
			teams,
			seasonDocOf({}),
			facts(new Map([[0, { drb: 60, rusPly: 40, drbEpa: 12, rusEpa: -2 }]])),
		);
		assert.closeTo(rows.find((r) => r.ctid === 0)!.epaPlay!, 0.1, 1e-9);
	});

	test("it is empty for a program with no tracked plays and for a season whose totals were not kept", () => {
		const kept = facts(new Map([[0, { pssYds: 3000 }]]));
		const rows = shapeProgramRows(teams, seasonDocOf({}), kept);
		assert.isTrue(rows.every((row) => row.epaPlay === undefined));
		const unkept = shapeProgramRows(teams, seasonDocOf({}), undefined);
		assert.isTrue(unkept.every((row) => row.epaPlay === undefined));
		assert.isTrue(
			shapeProgramRows(teams, seasonDocOf({})).every(
				(r) => r.epaPlay === undefined,
			),
		);
	});

	test("the list carries it for the season on show", () => {
		const list = shapeProgramList(
			SEASON,
			teams,
			seasonDocOf({}),
			facts(new Map([[1, { drb: 50, rusPly: 50, drbEpa: 20 }]])),
		);
		assert.closeTo(list.rows.find((r) => r.ctid === 1)!.epaPlay!, 0.2, 1e-9);
	});
});

describe("program list", () => {
	test("it counts the programs and the conferences and names each conference once", () => {
		const list = shapeProgramList(
			SEASON,
			[
				teamOf(0, "AAA"),
				teamOf(1, "BBB", { conference: "Big West" }),
				teamOf(2, "CCC", { conference: "ACC", division: "South" }),
			],
			seasonDocOf({ revealedWeek: 4 }),
		);
		assert.strictEqual(list.programs, 3);
		assert.deepStrictEqual(list.conferences, ["ACC", "Big West"]);
		assert.strictEqual(list.revealedWeek, 4);
		assert.lengthOf(list.rows, 3);
	});

	test("no key of a ready list names a rating", () => {
		const keys = new Set<string>();
		const walk = (value: unknown) => {
			if (Array.isArray(value)) {
				value.forEach(walk);
			} else if (value && typeof value === "object") {
				for (const [key, inner] of Object.entries(value)) {
					keys.add(key);
					walk(inner);
				}
			}
		};
		walk(shapeProgramList(SEASON, [teamOf(0, "AAA")], seasonDocOf({})));
		for (const hidden of ["ovr", "pot", "ratings", "skills"]) {
			assert.isFalse(keys.has(hidden));
		}
	});
});

const load = (events: UpdateEvent[] = ["firstRun"]) =>
	collegePrograms.load({
		inputs: {},
		updateEvents: new Set(events),
		prevInputs: {},
		prevOutput: {},
		conditions: {},
	}) as Promise<ProgramsData | undefined>;

describe("loading", () => {
	beforeAll(async () => {
		await openFakeLeague(LID);
		// The world build reads the executives, and a cache that was never filled makes that wait for it
		await resetCache({});
		local.playerBioInfo = await loadNames();
		g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
		g.setWithoutSavingToDB("season", SEASON);
	});

	beforeEach(() => {
		g.setWithoutSavingToDB("collegeLeague", true);
	});

	afterAll(() => {
		discardPending();
		closeFakeLeague();
	});

	test("it is off when the setting is off", async () => {
		g.setWithoutSavingToDB("collegeLeague", false);
		assert.deepStrictEqual(await load(), { enabled: false });
	});

	test("it says the world is being built when there is none", async () => {
		discardPending();
		await clearWorld();
		await commitPending();
		assert.deepStrictEqual(await load(), {
			enabled: true,
			building: true,
			season: SEASON,
		});
	});

	test("it recomputes only on the events that change it", async () => {
		assert.isDefined(await load(["gameSim"]));
		assert.isDefined(await load(["newPhase"]));
		assert.isUndefined(await load(["playerMovement"]));
	});

	test(
		"a world that is ready lists every program",
		async () => {
			await college.buildWorld(SEASON, SEEDS);
			await commitPending();
			const data = await load();
			if (!data?.enabled || data.building) {
				throw new Error("expected a built view");
			}
			assert.strictEqual(data.programs, SEEDS.length);
			assert.sameMembers(
				data.rows.map((row) => row.abbrev),
				SEEDS.map((seed) => seed.abbrev),
			);
			assert.isTrue(data.rows.every((row) => row.won === 0 && row.lost === 0));
		},
		LEAGUE_SETUP_TIMEOUT_MS,
	);
});
