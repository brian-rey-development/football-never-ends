import {
	afterAll,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
} from "vitest";
import type { Phase } from "../../../common/types/phase.ts";
import type { UpdateEvent } from "../../../common/types/updateEvents.ts";
import { PHASE } from "../../../common/constants.ts";
import { ROLE_TIERS, DEFAULT_LEVEL } from "@fne/football";
import { closeFakeLeague, openFakeLeague } from "../../../test/fakeLeague.ts";
import { resetCache } from "../../../test/helpers.ts";
import { setScoutingLevels } from "../../../test/setScoutingLevels.ts";
import college from "../../core/college/index.ts";
import develop from "../../core/player/develop.ts";
import { PROGRAMS } from "../../../common/collegePrograms.ts";
import { commitPending, discardPending } from "../../core/college/io/db.ts";
import { clearWorld } from "../../core/college/runtime/world.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import { loadNames } from "../../util/loadNames.ts";
import collegeProgram from "./index.ts";
import type { ProgramData } from "./types.ts";
import { COLLEGE_SEASON } from "../../../test/fixtures/college.ts";
import { bio } from "./fixtures.ts";
import playerGenerate from "../../core/player/generate.ts";
import proTeamGenerate from "../../core/team/generate.ts";

const LID = 7872;
const LEAGUE_SEED = 933;
const SEEDS = PROGRAMS.slice(0, 8);

const load = (
	abbrev: string,
	tab?: string,
	events: UpdateEvent[] = ["firstRun"],
) =>
	collegeProgram.load({
		inputs: collegeProgram.processInputs!({
			lid: String(LID),
			abbrev,
			...(tab ? { tab } : {}),
		}),
		updateEvents: new Set(events),
		prevInputs: undefined,
		prevOutput: {},
		conditions: {},
	}) as Promise<ProgramData | undefined>;

const proTeamsOnly = () => ({
	teams: helpers.getTeamsDefault().map(proTeamGenerate),
});

describe("loading", () => {
	beforeAll(async () => {
		await openFakeLeague(LID);
		// The board of the coming draft reads the needs of the pro teams from the cache
		await resetCache(proTeamsOnly());
		local.playerBioInfo = await loadNames();
		g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
		g.setWithoutSavingToDB("season", COLLEGE_SEASON);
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
		assert.deepStrictEqual(await load("ZZZ"), { enabled: false });
	});

	test("it says the world is being built when there is none", async () => {
		discardPending();
		await clearWorld();
		await commitPending();
		assert.deepStrictEqual(await load("ZZZ"), {
			enabled: true,
			building: true,
			season: COLLEGE_SEASON,
		});
	});

	describe("with a world", () => {
		beforeAll(async () => {
			await college.buildWorld(COLLEGE_SEASON, SEEDS);
			await commitPending();
		});

		beforeEach(async () => {
			discardPending();
			g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
			await resetCache(proTeamsOnly());
		});

		test("the tab defaults to the overview and an unknown tab is the overview", async () => {
			const first = SEEDS[0]!.abbrev;
			const data = await load(first, "nonsense");
			if (!data?.enabled || data.building) {
				throw new Error("expected a built view");
			}
			assert.strictEqual(data.tab, "overview");
			assert.strictEqual(
				((await load(first, "roster")) as { tab: string }).tab,
				"roster",
			);
		});

		test("an abbreviation that matches no program is a ready state without a page", async () => {
			const data = await load("NOPE");
			assert.deepStrictEqual(data, {
				enabled: true,
				building: false,
				season: COLLEGE_SEASON,
				tab: "overview",
				page: undefined,
			});
		});

		test("a program of a world that has not played yet has a roster and its whole schedule to come", async () => {
			const abbrev = SEEDS[0]!.abbrev;
			const data = await load(abbrev.toLowerCase());
			if (!data?.enabled || data.building || !data.page) {
				throw new Error("expected a program page");
			}
			const { page } = data;
			assert.strictEqual(page.header.abbrev, abbrev);
			assert.isAbove(page.roster.rows.length, 0);
			assert.deepStrictEqual(page.schedule.games, []);
			assert.isAbove(page.schedule.upcoming.length, 0);
			assert.isTrue(page.roster.rows.every((row) => row.age > 0));
		});

		test("a played season fills the results and keeps the games still to come after the last week", async () => {
			await college.revealThrough(COLLEGE_SEASON, 4);
			const data = await load(SEEDS[0]!.abbrev);
			if (!data?.enabled || data.building || !data.page) {
				throw new Error("expected a program page");
			}
			const { schedule } = data.page;
			assert.isAbove(schedule.games.length, 0);
			assert.isTrue(schedule.upcoming.every((row) => row.week > 4));
			assert.isAbove(data.page.overview.margins.length, 0);
		});

		test("the draft class is the one of the college season, which the offseason moves a year ahead of the pro season", async () => {
			const draftYearAt = async (phase: Phase) => {
				g.setWithoutSavingToDB("phase", phase);
				const data = await load(SEEDS[0]!.abbrev);
				if (!data?.enabled || data.building || !data.page) {
					throw new Error("expected a program page");
				}
				return data.page.overview.draftYear;
			};
			assert.strictEqual(
				await draftYearAt(PHASE.REGULAR_SEASON),
				COLLEGE_SEASON,
			);
			assert.strictEqual(await draftYearAt(PHASE.DRAFT), COLLEGE_SEASON + 1);
			g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
		});

		const PRO_PLAYERS = 60;
		const PRO_TID = 1;
		const PRO_AGE = 26;
		const USER_TID = 0;

		const proPlayers = () => {
			const rows = [];
			for (let i = 0; i < PRO_PLAYERS; i++) {
				const p = playerGenerate(PRO_TID, PRO_AGE, COLLEGE_SEASON - 4, true);
				develop(p, 0);
				rows.push({ ...p, pid: i });
			}
			return rows;
		};

		const built = async (abbrev: string) => {
			const data = await load(abbrev);
			if (!data?.enabled || data.building || !data.page) {
				throw new Error("expected a program page");
			}
			return data.page;
		};

		const prospectsOfWorld = async () =>
			(await Promise.all(SEEDS.map((seed) => built(seed.abbrev)))).flatMap(
				(page) => page.overview.prospects,
			);

		test("a draft prospect names no role while the league has no starter at the position, and a role once it has", async () => {
			g.setWithoutSavingToDB("userTid", USER_TID);
			const before = await prospectsOfWorld();
			assert.isNotEmpty(before);
			assert.isTrue(before.every((row) => row.role === undefined));

			await resetCache({
				teams: helpers.getTeamsDefault().map(proTeamGenerate),
				players: proPlayers(),
			});
			setScoutingLevels({ [USER_TID]: DEFAULT_LEVEL });
			const after = await prospectsOfWorld();
			const roles = after.flatMap((row) => (row.role ? [row.role] : []));
			assert.isNotEmpty(roles);
			const tiers: readonly string[] = ROLE_TIERS;
			for (const role of roles) {
				assert.include(tiers, role.likely);
				assert.include(tiers, role.best);
				assert.include(tiers, role.worst);
			}
			for (const row of after) {
				for (const key of ["ovr", "pot", "ovrRange", "potRange"]) {
					assert.notProperty(row, key);
				}
			}
		});

		test("a program counts the players it sent to the last five drafts, and none from a class before them", async () => {
			const { header } = await built(SEEDS[0]!.abbrev);
			const rows = proPlayers();
			const from = (
				index: number,
				year: number,
				round: number,
				ctid: number,
			) => ({
				...rows[index]!,
				draft: { ...rows[index]!.draft, year, round },
				collegeCareer: {
					...bio(0).collegeCareer!,
					ctid,
				},
			});
			const before = SEEDS.length;
			await resetCache({
				teams: helpers.getTeamsDefault().map(proTeamGenerate),
				players: [
					from(0, COLLEGE_SEASON - 1, 1, header.ctid),
					from(1, COLLEGE_SEASON - 5, 3, header.ctid),
					from(2, COLLEGE_SEASON - 3, 7, header.ctid),
					from(3, COLLEGE_SEASON - 6, 1, header.ctid),
					from(4, COLLEGE_SEASON - 2, 1, (header.ctid + 1) % before),
					from(5, COLLEGE_SEASON - 2, 0, header.ctid),
				],
			});
			const page = await built(SEEDS[0]!.abbrev);
			assert.deepStrictEqual(page.tiles.draftPicks, {
				total: 3,
				firstRound: 1,
			});
		});

		test("the yards the program gained and allowed come from the games it played", async () => {
			await college.revealThrough(COLLEGE_SEASON, 4);
			const { tiles, schedule } = await built(SEEDS[0]!.abbrev);
			assert.isAbove(schedule.games.length, 0);
			assert.isAbove(tiles.yardsFor!, 0);
			assert.isAbove(tiles.yardsAgainst!, 0);
		});

		test("it recomputes on the events that change it and when the program or tab does", async () => {
			const inputs = { abbrev: SEEDS[0]!.abbrev, tab: "overview" as const };
			const run = (events: UpdateEvent[], prev: typeof inputs | undefined) =>
				collegeProgram.load({
					inputs,
					updateEvents: new Set(events),
					prevInputs: prev,
					prevOutput: {},
					conditions: {},
				});
			assert.isUndefined(await run(["playerMovement"], inputs));
			assert.isDefined(await run(["gameSim"], inputs));
			assert.isDefined(
				await run(["playerMovement"], { ...inputs, tab: "roster" as never }),
			);
		});
	});
});
