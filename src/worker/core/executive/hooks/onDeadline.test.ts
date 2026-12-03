import "fake-indexeddb/auto";
import {
	afterAll,
	afterEach,
	assert,
	beforeAll,
	beforeEach,
	describe,
	test,
	vi,
} from "vitest";
import { PHASE } from "../../../../common/constants.ts";
import { defaultGameAttributes } from "../../../../common/defaultGameAttributes.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import { cleanup } from "../../../../test/smoke-helpers.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import newPhaseAfterTradeDeadline from "../../phase/newPhaseAfterTradeDeadline.ts";
import { advanceDay, resetDayCursors, windowStart } from "./advanceDay.ts";
import { onTradeDeadline } from "./onDeadline.ts";
import * as speakModule from "./speak.ts";
import { gmOf, makeTrade, rosterOf } from "../testing/tradeFixtures.ts";
import { freshExecutives, openTestLeague } from "../testing/testLeague.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";

const A = 1;
const B = 2;
const C = 3;

let basePhase: Phase;

beforeAll(async () => {
	await openTestLeague();
	basePhase = g.get("phase");
}, LEAGUE_SETUP_TIMEOUT_MS);
afterAll(cleanup);

beforeEach(async () => {
	g.setWithoutSavingToDB(
		"executiveQuoteUsage",
		defaultGameAttributes.executiveQuoteUsage,
	);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	resetDayCursors();
	await idb.cache.events.clear();
	await freshExecutives();
});

afterEach(() => {
	vi.restoreAllMocks();
	g.setWithoutSavingToDB("phase", basePhase);
	resetDayCursors();
});

const swap = async (x: number, y: number) => {
	const a = (await rosterOf(x))[0]!;
	const b = (await rosterOf(y))[0]!;
	await makeTrade({ tid: x, pids: [a.pid] }, { tid: y, pids: [b.pid] });
	await makeTrade({ tid: x, pids: [b.pid] }, { tid: y, pids: [a.pid] });
};

const spokenEids = async () => {
	const spy = vi.spyOn(speakModule, "speak");
	await onTradeDeadline();
	return spy.mock.calls.map(([input]) => input.eid);
};

const eidOf = async (tid: number) => (await gmOf(tid)).eid;

describe("the deadline window (R24)", () => {
	test("a team with a trade in the last game day does not get a deadline quote", async () => {
		await advanceDay();
		await swap(A, B);
		await advanceDay();
		const eids = await spokenEids();
		assert.notInclude(eids, await eidOf(A));
		assert.notInclude(eids, await eidOf(B));
		assert.include(eids, await eidOf(C));
	});

	test("a team that traded two weeks earlier does", async () => {
		await swap(A, B);
		await advanceDay();
		await advanceDay();
		await advanceDay();
		const eids = await spokenEids();
		assert.include(eids, await eidOf(A));
		assert.include(eids, await eidOf(B));
	});

	test("with no cursors the whole regular season is the window", async () => {
		await swap(A, B);
		const eids = await spokenEids();
		assert.notInclude(eids, await eidOf(A));
		assert.include(eids, await eidOf(C));
	});

	test("a trade outside the regular season is not in the window", async () => {
		g.setWithoutSavingToDB("phase", PHASE.PRESEASON);
		await swap(A, B);
		g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
		const eids = await spokenEids();
		assert.include(eids, await eidOf(A));
	});

	test("cursors from another league or season are ignored", async () => {
		await advanceDay();
		await advanceDay();
		const lid = g.get("lid");
		const season = g.get("season");
		assert.isNumber(windowStart(lid, season));
		assert.isUndefined(windowStart(lid + 1, season));
		assert.isUndefined(windowStart(lid, season + 1));
	});
});

describe("advanceDay", () => {
	test("advanceDay does nothing outside the regular season", async () => {
		g.setWithoutSavingToDB("phase", PHASE.PLAYOFFS);
		const spy = vi.spyOn(idb.cache, "nextId");
		await advanceDay();
		assert.strictEqual(spy.mock.calls.length, 0);
		assert.isUndefined(windowStart(g.get("lid"), g.get("season")));
	});

	test("the first day has no window start yet", async () => {
		await advanceDay();
		assert.isUndefined(windowStart(g.get("lid"), g.get("season")));
		await advanceDay();
		assert.isNumber(windowStart(g.get("lid"), g.get("season")));
	});
});

describe("deadline quotes", () => {
	test("they carry no pick facts and name the team and a position", async () => {
		const spy = vi.spyOn(speakModule, "speak");
		await onTradeDeadline();
		assert.strictEqual(spy.mock.calls.length, 31);
		for (const [input] of spy.mock.calls) {
			assert.strictEqual(input.occasion, "tradeDeadline");
			assert.isUndefined(input.facts.round);
			assert.isUndefined(input.facts.aRound);
			assert.isUndefined(input.facts.pickSeason);
			assert.isString(input.facts.teamRegion);
			assert.deepEqual(input.salt, [g.get("season")]);
		}
		assert.isTrue(spy.mock.calls.some(([i]) => i.facts.position !== undefined));
	});

	test("it never touches Math.random", async () => {
		const spy = vi.spyOn(Math, "random");
		await onTradeDeadline();
		assert.strictEqual(spy.mock.calls.length, 0);
	});

	test("the hook failing does not break the phase change", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.spyOn(idb.cache.executives, "getAll").mockRejectedValue(
			new Error("down"),
		);
		assert.deepEqual(await newPhaseAfterTradeDeadline(), {});
	});

	test("the phase change runs the hook", async () => {
		const spy = vi.spyOn(speakModule, "speak");
		assert.deepEqual(await newPhaseAfterTradeDeadline(), {});
		assert.strictEqual(spy.mock.calls.length, 31);
	});
});
