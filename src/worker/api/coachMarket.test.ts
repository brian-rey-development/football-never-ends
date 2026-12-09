import "fake-indexeddb/auto";
import {
	afterAll,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
} from "vitest";
import { PHASE } from "../../common/constants.ts";
import type { CoachExecutive, Executive } from "../../common/executiveTypes.ts";
import {
	cleanup,
	createSimLeague,
	STARTING_SEASON,
} from "../../test/smoke-helpers.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../test/timeouts.ts";
import {
	availableCoaches,
	coachCareer,
} from "../core/executive/coach/index.ts";
import { isCoach, isDc, isGm, isOc } from "../core/executive/index.ts";
import {
	assertNoHiddenFields,
	type Sentinels,
} from "../core/executive/testing/assertNoHiddenFields.ts";
import connectMeta from "../db/connectMeta.ts";
import { idb } from "../db/idb.ts";
import { SafeIdb } from "../db/SafeIdb.ts";
import g from "../util/g.ts";
import { fireHeadCoach, hireHeadCoach } from "./coachMarket.ts";
import { poolOf } from "../core/executive/testing/internals.ts";
import { HIRED_RAPPORT } from "../core/executive/testing/internals.ts";
import { ensureExecutives } from "../core/executive/testing/internals.ts";

const USER_TID = 0;
const SEASON = STARTING_SEASON + 3;
const GAMES = 17;
const NO_PLAYOFFS = -1;

const coaches = async () =>
	(await idb.cache.executives.getAll())
		.filter(isCoach)
		.toSorted((a, b) => a.eid - b.eid);

const usersCoach = async () =>
	(await coaches()).find((c) =>
		c.tenures.some((t) => t.end === undefined && t.tid === USER_TID),
	);

// Short numbers like 1 or 0.5 match counts and ranks that are not leaks
const MIN_DECIMALS = 4;
const distinctive = (n: number) =>
	(String(n).split(".")[1]?.length ?? 0) >= MIN_DECIMALS;

const candidates = async () => poolOf(await coaches(), SEASON);

const usersCoordinators = async () => {
	const people = await idb.cache.executives.getAll();
	return [...people.filter(isOc), ...people.filter(isDc)].filter((p) =>
		p.tenures.some((t) => t.end === undefined && t.tid === USER_TID),
	);
};

const coachEvents = async () =>
	(await idb.cache.events.getAll()).filter(
		(event) =>
			event.type === "executiveChange" && event.text?.includes("head coach"),
	);

let snapshot: Executive[] = [];

beforeAll(async () => {
	idb.league = undefined as never;
	idb.meta = new SafeIdb(connectMeta);
	await createSimLeague("Coach market");
	snapshot = await idb.cache.executives.getAll();
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("phase", PHASE.DRAFT_LOTTERY);
}, LEAGUE_SETUP_TIMEOUT_MS);
afterAll(cleanup);

beforeEach(async () => {
	await idb.cache.executives.clear();
	await idb.cache.executives.addAll(snapshot);
});

describe("fireHeadCoach", () => {
	test("closes the user's coach tenure as fired and logs it", async () => {
		const before = await usersCoach();
		const known = (await coachEvents()).length;
		assert.deepStrictEqual(await fireHeadCoach(), { ok: true });
		const after = (await coaches()).find((c) => c.eid === before!.eid)!;
		const tenure = after.tenures.at(-1)!;
		assert.strictEqual(tenure.endReason, "fired");
		assert.strictEqual(tenure.end?.season, SEASON);
		assert.isUndefined(await usersCoach());
		const events = (await coachEvents()).slice(known);
		assert.lengthOf(events, 1);
		assert.include(events[0]!.text, "fired head coach");
	});

	test("the fired coach stays in the store and the team stays without one when the league is reconciled", async () => {
		const before = await usersCoach();
		await fireHeadCoach();
		await ensureExecutives();
		assert.isUndefined(await usersCoach());
		assert.isDefined((await coaches()).find((c) => c.eid === before!.eid));
	});

	test("with no coach there is nobody to fire", async () => {
		await fireHeadCoach();
		const result = await fireHeadCoach();
		assert.isFalse(result.ok);
	});
});

describe("hireHeadCoach", () => {
	test("hires an available coach into the vacancy", async () => {
		await fireHeadCoach();
		const [pick] = await candidates();
		const known = (await coachEvents()).length;
		assert.deepStrictEqual(await hireHeadCoach(pick!.eid), { ok: true });
		const hired = await usersCoach();
		assert.strictEqual(hired?.eid, pick!.eid);
		const tenure = hired!.tenures.at(-1)!;
		assert.strictEqual(tenure.rapport, HIRED_RAPPORT);
		assert.strictEqual(tenure.reviewedFrom, SEASON);
		assert.lengthOf(hired!.tenures, pick!.tenures.length + 1);
		const events = (await coachEvents()).slice(known);
		assert.include(events.at(-1)!.text, "hired head coach");
	});

	test("refuses while the team has a coach", async () => {
		const [pick] = await candidates();
		const result = await hireHeadCoach(pick!.eid);
		assert.isFalse(result.ok);
		assert.isTrue(await usersCoach().then((c) => c !== undefined));
	});

	test("refuses a coach who has a job, a person who is not a coach and an unknown eid", async () => {
		await fireHeadCoach();
		const employed = (await coaches()).find((c) =>
			c.tenures.some((t) => t.end === undefined),
		)!;
		const gm = (await idb.cache.executives.getAll()).find(isGm)!;
		for (const eid of [employed.eid, gm.eid, 999_999, Number.NaN, -1.5]) {
			const result = await hireHeadCoach(eid);
			assert.isFalse(result.ok, String(eid));
		}
		assert.isUndefined(await usersCoach());
	});

	test("refuses a retired coach", async () => {
		await fireHeadCoach();
		const [pick] = await candidates();
		await idb.cache.executives.put({
			...pick!,
			tenures: [
				{
					tid: 7,
					start: { season: SEASON - 5, phase: PHASE.PRESEASON },
					end: { season: SEASON - 1, phase: PHASE.DRAFT_LOTTERY },
					endReason: "retired",
				},
			],
		});
		assert.isFalse((await hireHeadCoach(pick!.eid)).ok);
	});
});

describe("saving", () => {
	const stored = (eid: number) => idb.league.get("executives", eid);

	test("a firing and a hire are in the league database at once", async () => {
		const before = (await usersCoach())!;
		await fireHeadCoach();
		const fired = (await stored(before.eid)) as CoachExecutive;
		assert.strictEqual(fired.tenures.at(-1)!.endReason, "fired");
		const [pick] = await candidates();
		await hireHeadCoach(pick!.eid);
		const hired = (await stored(pick!.eid)) as CoachExecutive;
		assert.strictEqual(hired.tenures.at(-1)!.tid, USER_TID);
		assert.isUndefined(hired.tenures.at(-1)!.end);
	});
});

describe("views", () => {
	test("availableCoaches lists the pool best reputation first with public facts only", async () => {
		const list = await availableCoaches();
		const pool = await candidates();
		assert.sameMembers(
			list.map((c) => c.eid),
			pool.map((c) => c.eid),
		);
		for (const coach of list) {
			for (const grade of Object.values(coach.grades)) {
				assert.isAtLeast(grade.stars, 1);
				assert.isAtMost(grade.stars, 5);
			}
			assert.isDefined(coach.scheme.offense);
			assert.isAtLeast(coach.age, 30);
		}
		const sentinels: Sentinels = {
			strings: [],
			tokens: [
				"teacher",
				"motivator",
				"gameManager",
				"offensiveMind",
				"defensiveMind",
			],
			numbers: pool
				.flatMap((c) => Object.values(c.traits))
				.filter((n) => typeof n === "number" && distinctive(n)) as number[],
		};
		assertNoHiddenFields(list, sentinels);
	});

	test("coachCareer lists the seasons of his tenures by team and his college stints", async () => {
		const coach = (await usersCoach()) as CoachExecutive;
		const withHistory: CoachExecutive = {
			...coach,
			tenures: [
				{
					tid: 3,
					start: { season: STARTING_SEASON, phase: PHASE.PRESEASON },
					end: { season: STARTING_SEASON + 1, phase: PHASE.DRAFT_LOTTERY },
					endReason: "fired",
				},
				{
					tid: USER_TID,
					start: { season: STARTING_SEASON + 2, phase: PHASE.PRESEASON },
				},
			],
			collegeStints: [
				{
					ctid: 2,
					program: "State",
					startSeason: STARTING_SEASON - 4,
					endSeason: STARTING_SEASON - 1,
					won: 30,
					lost: 10,
				},
			],
		};
		for (const first of await idb.cache.teamSeasons.getAll()) {
			if (first.tid === 3 || first.tid === USER_TID) {
				for (let season = STARTING_SEASON; season <= SEASON; season++) {
					const existing = await idb.cache.teamSeasons.indexGet(
						"teamSeasonsBySeasonTid",
						[season, first.tid],
					);
					const base = existing ?? { ...first, season };
					if (!existing) {
						delete (base as { rid?: number }).rid;
					}
					await idb.cache.teamSeasons.put({
						...base,
						won: 9,
						lost: GAMES - 9,
						tied: 0,
						playoffRoundsWon: NO_PLAYOFFS,
					});
				}
			}
		}
		const career = await coachCareer(withHistory);
		assert.deepStrictEqual(
			career.seasons.map((row) => [row.season, row.tid]),
			[
				[STARTING_SEASON, 3],
				[STARTING_SEASON + 1, 3],
				[STARTING_SEASON + 2, USER_TID],
				[STARTING_SEASON + 3, USER_TID],
			],
		);
		assert.strictEqual(career.seasons[0]!.won, 9);
		assert.deepStrictEqual(career.college, withHistory.collegeStints);
	});
});

describe("the coordinators of the user's team", () => {
	test("leave with the head coach, and the next one brings a pair on the same schemes", async () => {
		const before = await usersCoordinators();
		assert.lengthOf(before, 2);
		await fireHeadCoach();
		assert.lengthOf(await usersCoordinators(), 0);
		const [candidate] = await candidates();
		await hireHeadCoach(candidate!.eid);
		const after = await usersCoordinators();
		assert.deepStrictEqual(
			after.map((p) => [p.role, p.scheme, p.tenures.at(-1)!.hcEid]),
			[
				["oc", candidate!.scheme.offense, candidate!.eid],
				["dc", candidate!.scheme.defense, candidate!.eid],
			],
		);
		assert.isEmpty(
			after.filter((p) => before.some((old) => old.eid === p.eid)),
		);
	});
});
