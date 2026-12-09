import "fake-indexeddb/auto";
import {
	afterAll,
	afterEach,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
} from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import type {
	CoachExecutive,
	Executive,
} from "../../../../common/executiveTypes.ts";
import { withSeededRandom } from "../../../../test/helpers.ts";
import {
	cleanup,
	createSimLeague,
	STARTING_SEASON,
} from "../../../../test/smoke-helpers.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";
import connectMeta from "../../../db/connectMeta.ts";
import { idb } from "../../../db/idb.ts";
import { SafeIdb } from "../../../db/SafeIdb.ts";
import g from "../../../util/g.ts";
import { ensureUserCoach } from "./userVacancy.ts";
import { ensureExecutives } from "../gm/ensureExecutives.ts";
import { isCoach, isDc, isOc } from "../kernel/roles.ts";
import { openTenureOf } from "../kernel/tenure.ts";
import { runSeasonReview, setGmTurnover } from "../gm/seasonReview.ts";
import { MAX_COACH_CHANGES } from "./review.ts";
import { POOL_MAX, POOL_MIN, poolOf } from "./pool.ts";
import { HIRED_RAPPORT } from "./rapport.ts";

const SEED = 11;
const USER_TID = 0;
const LOSER_TID = 5;
const NUM_TEAMS = 32;
const SEASONS = 3;
const LAST_SEASON = STARTING_SEASON + SEASONS - 1;
const GAMES = 17;
const MISSED = -1;

type Record = { won: number; playoffRoundsWon: number };

const STEADY: Record = { won: 10, playoffRoundsWon: 0 };
const LOSING: Record = { won: 2, playoffRoundsWon: MISSED };

const coaches = async () =>
	(await idb.cache.executives.getAll())
		.filter(isCoach)
		.toSorted((a, b) => a.eid - b.eid);

const openOn = (all: readonly CoachExecutive[], tid: number) =>
	all.filter((c) =>
		c.tenures.some((t) => t.end === undefined && t.tid === tid),
	);

const coordinatorsOn = async (tid: number) => {
	const people = await idb.cache.executives.getAll();
	return [...people.filter(isOc), ...people.filter(isDc)].filter(
		(p) => openTenureOf(p)?.tid === tid,
	);
};

const coachEvents = async () =>
	(await idb.cache.events.getAll()).filter(
		(event) =>
			event.type === "executiveChange" && event.text?.includes("head coach"),
	);

const giveRecords = async (recordOf: (tid: number) => Record) => {
	for (const first of await idb.cache.teamSeasons.getAll()) {
		for (let season = STARTING_SEASON; season <= LAST_SEASON; season++) {
			const { won, playoffRoundsWon } = recordOf(first.tid);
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
				won,
				lost: GAMES - won,
				playoffRoundsWon,
			});
		}
	}
};

const withRapport = (rapport: number) => (coach: CoachExecutive) => ({
	...coach,
	tenures: coach.tenures.map((t) => ({
		...t,
		rapport,
		reviewedFrom: STARTING_SEASON,
	})),
});

const summary = (all: readonly CoachExecutive[]) =>
	all.map((c) => [
		c.eid,
		c.tenures.map(({ tid, endReason, rapport }) => ({
			tid,
			endReason,
			rapport,
		})),
	]);

let snapshot: Executive[] = [];

beforeAll(async () => {
	idb.league = undefined as never;
	idb.meta = new SafeIdb(connectMeta);
	await withSeededRandom(SEED, () => createSimLeague("Coach review"));
	snapshot = await idb.cache.executives.getAll();
	g.setWithoutSavingToDB("season", LAST_SEASON);
	g.setWithoutSavingToDB("phase", PHASE.DRAFT_LOTTERY);
	await giveRecords((tid) => (tid === LOSER_TID ? LOSING : STEADY));
}, LEAGUE_SETUP_TIMEOUT_MS);
afterAll(cleanup);

// Every coach on cold terms with his GM, so a losing team's firing is certain
const resetLeague = async (rapport: number) => {
	await idb.cache.executives.clear();
	await idb.cache.executives.addAll(
		snapshot.map((p) => (isCoach(p) ? withRapport(rapport)(p) : p)),
	);
};

beforeEach(() => resetLeague(0));
afterEach(() => setGmTurnover(true));

describe("the coach review", () => {
	test("with turnover off no coach changes", async () => {
		setGmTurnover(false);
		const before = await coaches();
		await runSeasonReview();
		assert.deepStrictEqual(await coaches(), before);
	});

	test("a coach with three losing seasons and cold terms is fired and replaced the same day", async () => {
		const [before] = openOn(await coaches(), LOSER_TID);
		await runSeasonReview();
		const all = await coaches();
		const fired = all.find((c) => c.eid === before!.eid)!;
		const tenure = fired.tenures.at(-1)!;
		assert.strictEqual(tenure.endReason, "fired");
		assert.strictEqual(tenure.end?.season, LAST_SEASON);
		const [successor, ...extra] = openOn(all, LOSER_TID);
		assert.lengthOf(extra, 0);
		assert.notStrictEqual(successor!.eid, before!.eid);
		assert.strictEqual(successor!.tenures.at(-1)!.rapport, HIRED_RAPPORT);
		assert.strictEqual(successor!.tenures.at(-1)!.reviewedFrom, LAST_SEASON);
	});

	test("every AI team still has exactly one coach and the user's coach is left alone", async () => {
		const before = openOn(await coaches(), USER_TID)[0]!;
		await runSeasonReview();
		const all = await coaches();
		for (let tid = 0; tid < NUM_TEAMS; tid++) {
			assert.lengthOf(openOn(all, tid), 1, `team ${tid}`);
		}
		const after = openOn(all, USER_TID)[0]!;
		assert.strictEqual(after.eid, before.eid);
	});

	test("the user's coach is not fired for losing, though his rapport moves", async () => {
		await giveRecords(() => LOSING);
		try {
			const before = openOn(await coaches(), USER_TID)[0]!;
			await runSeasonReview();
			const after = openOn(await coaches(), USER_TID)[0]!;
			assert.strictEqual(after.eid, before.eid);
			assert.isUndefined(after.tenures.at(-1)!.end);
		} finally {
			await giveRecords((tid) => (tid === LOSER_TID ? LOSING : STEADY));
		}
	});

	test("every departure is announced with who was hired", async () => {
		const known = (await coachEvents()).length;
		await runSeasonReview();
		const exits = (await coaches()).flatMap((c) =>
			c.tenures.filter((t) => t.endReason !== undefined),
		);
		const events = (await coachEvents()).slice(known);
		assert.isAtLeast(exits.length, 1);
		assert.lengthOf(events, exits.length);
		const firing = events.find((event) => event.tids?.includes(LOSER_TID));
		assert.include(firing?.text, "fired head coach");
		assert.include(firing?.text, "and hired");
		assert.notInclude(firing?.text ?? "", "—");
	});

	test("changes per offseason are capped when every team is losing", async () => {
		await giveRecords(() => LOSING);
		try {
			await runSeasonReview();
			const exits = (await coaches()).flatMap((c) =>
				c.tenures.filter((t) => t.endReason !== undefined),
			);
			assert.strictEqual(exits.length, MAX_COACH_CHANGES);
		} finally {
			await giveRecords((tid) => (tid === LOSER_TID ? LOSING : STEADY));
		}
	});

	test("the pool stays between its bounds and fired coaches stay in the store", async () => {
		await runSeasonReview();
		const all = await coaches();
		const size = poolOf(all, LAST_SEASON).length;
		assert.isAtLeast(size, POOL_MIN);
		assert.isAtMost(size, POOL_MAX);
		const fired = all.filter((c) => c.tenures.at(-1)?.endReason === "fired");
		assert.isAtLeast(fired.length, 1);
	});

	test("running it twice on the same league gives the same result", async () => {
		await runSeasonReview();
		const first = await coaches();
		await resetLeague(0);
		await runSeasonReview();
		assert.deepStrictEqual(summary(await coaches()), summary(first));
	});

	test("a retired coach leaves the pool for good", async () => {
		await resetLeague(0.5);
		const old = openOn(await coaches(), 9)[0]!;
		await idb.cache.executives.put({
			...old,
			born: { year: LAST_SEASON - 90 },
		});
		await runSeasonReview();
		const after = (await coaches()).find((c) => c.eid === old.eid)!;
		assert.strictEqual(after.tenures.at(-1)!.endReason, "retired");
		assert.notInclude(
			poolOf(await coaches(), LAST_SEASON).map((c) => c.eid),
			old.eid,
		);
	});
});

describe("the user's vacancy", () => {
	test("reconciling leaves a team that fired its coach without one, and the preseason fills it", async () => {
		const [coach] = openOn(await coaches(), USER_TID);
		await idb.cache.executives.put({
			...coach!,
			tenures: coach!.tenures.map((t) => ({
				...t,
				end: { season: LAST_SEASON, phase: PHASE.DRAFT_LOTTERY },
				endReason: "fired" as const,
			})),
		});
		await ensureExecutives();
		assert.lengthOf(openOn(await coaches(), USER_TID), 0);
		assert.lengthOf(await coordinatorsOn(USER_TID), 0);
		const known = (await coachEvents()).length;
		await ensureUserCoach();
		const [hired] = openOn(await coaches(), USER_TID);
		assert.isDefined(hired);
		assert.notStrictEqual(hired!.eid, coach!.eid);
		assert.deepStrictEqual(
			(await coordinatorsOn(USER_TID)).map((p) => [
				p.role,
				openTenureOf(p)!.hcEid,
				p.scheme,
			]),
			[
				["oc", hired!.eid, hired!.scheme.offense],
				["dc", hired!.eid, hired!.scheme.defense],
			],
		);
		assert.lengthOf(await coachEvents(), known + 1);
	});
});

describe("coordinators at the season review", () => {
	const OLD = { year: LAST_SEASON - 90 };

	test("a fired head coach takes the pair, and the successor brings a new one", async () => {
		const before = await coordinatorsOn(LOSER_TID);
		await runSeasonReview();
		const [successor] = openOn(await coaches(), LOSER_TID);
		const after = await coordinatorsOn(LOSER_TID);
		assert.deepStrictEqual(
			after.map((p) => [p.role, p.scheme, openTenureOf(p)!.hcEid]),
			[
				["oc", successor!.scheme.offense, successor!.eid],
				["dc", successor!.scheme.defense, successor!.eid],
			],
		);
		assert.isEmpty(
			after.filter((p) => before.some((old) => old.eid === p.eid)),
		);
	});

	test("an old one retires, the user's included, and the replacement runs the head coach's scheme from now", async () => {
		await resetLeague(0.5);
		const [oc, dc] = await coordinatorsOn(USER_TID);
		await idb.cache.executives.put({ ...oc!, born: OLD });
		await runSeasonReview();
		const retired = (await idb.cache.executives.get(oc!.eid))!;
		assert.strictEqual(retired.tenures.at(-1)!.endReason, "retired");
		const [head] = openOn(await coaches(), USER_TID);
		const [next, same] = await coordinatorsOn(USER_TID);
		assert.strictEqual(same!.eid, dc!.eid);
		assert.notStrictEqual(next!.eid, oc!.eid);
		assert.strictEqual(next!.scheme, head!.scheme.offense);
		assert.strictEqual(openTenureOf(next!)!.start.season, LAST_SEASON);
	});
});
