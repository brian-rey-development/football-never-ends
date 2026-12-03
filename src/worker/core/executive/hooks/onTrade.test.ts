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
import { defaultGameAttributes } from "../../../../common/defaultGameAttributes.ts";
import { cleanup } from "../../../../test/smoke-helpers.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { tradeMemory } from "./onTrade.ts";
import * as speakModule from "./speak.ts";
import {
	gmOf,
	makeTrade,
	picksOf,
	rosterOf,
} from "../testing/tradeFixtures.ts";
import { freshExecutives, openTestLeague } from "../testing/testLeague.ts";
import { updateExecutive } from "../kernel/store.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";

const USER = 0;
const AI_A = 1;
const AI_B = 2;

beforeAll(openTestLeague, LEAGUE_SETUP_TIMEOUT_MS);
afterAll(cleanup);

beforeEach(async () => {
	g.setWithoutSavingToDB(
		"executiveQuoteUsage",
		defaultGameAttributes.executiveQuoteUsage,
	);
	await freshExecutives();
});

afterEach(() => {
	vi.restoreAllMocks();
});

const firstPlayer = async (tid: number) => {
	const p = (await rosterOf(tid))[0]!;
	const named = { ...p, lastName: `Last${p.pid}` };
	await idb.cache.players.put(named);
	return named;
};

const userTradeWithAi = async (dv: number | undefined, withPick = false) => {
	const mine = await firstPlayer(USER);
	const theirs = await firstPlayer(AI_A);
	const [pick] = withPick ? await picksOf(AI_A) : [];
	const undo = await makeTrade(
		{ tid: USER, pids: [mine.pid] },
		{ tid: AI_A, pids: [theirs.pid], dpids: pick ? [pick.dpid] : [] },
		dv === undefined ? undefined : { dv },
	);
	return { mine, theirs, pick, undo };
};

describe("tradeMemory", () => {
	const input = {
		received: [4],
		receivedPicks: [9],
		sent: [{ pid: 5, ovr: 60 }],
		eid: 12,
		clock: { season: 2030, week: 3 },
	};

	test("valence follows dv and is clamped", () => {
		assert.closeTo(tradeMemory({ ...input, dv: 5 }).valence, 0.5, 1e-9);
		assert.strictEqual(tradeMemory({ ...input, dv: 99 }).valence, 1);
		assert.strictEqual(tradeMemory({ ...input, dv: -99 }).valence, -1);
	});

	test("intensity grows with how lopsided the deal was", () => {
		assert.closeTo(tradeMemory({ ...input, dv: 0 }).intensity, 0.3, 1e-9);
		assert.closeTo(tradeMemory({ ...input, dv: -10 }).intensity, 0.7, 1e-9);
	});

	test("it carries the event, the assets and a four week watch", () => {
		const memory = tradeMemory({ ...input, dv: 2 });
		assert.strictEqual(memory.kind, "trade");
		assert.strictEqual(memory.eventEid, 12);
		assert.deepEqual(memory.pids, [4]);
		assert.deepEqual(memory.dpids, [9]);
		assert.deepEqual(memory.follow, { weeksLeft: 4, sent: input.sent });
	});
});

describe("processTrade hook", () => {
	test("a user trade records one memory with valence from dv and a follow-up", async () => {
		const { mine, theirs } = await userTradeWithAi(4);
		const gm = await gmOf(AI_A);
		assert.strictEqual(gm.memories.length, 1);
		const [memory] = gm.memories;
		assert.strictEqual(memory!.kind, "trade");
		assert.closeTo(memory!.valence, 0.4, 1e-9);
		assert.deepEqual(memory!.pids, [mine.pid]);
		assert.strictEqual(memory!.follow!.weeksLeft, 4);
		assert.deepEqual(
			memory!.follow!.sent.map((s) => s.pid),
			[theirs.pid],
		);
		assert.isNumber(memory!.follow!.sent[0]!.ovr);
	});

	test("an AI to AI trade records no memory and can quote both GMs", async () => {
		const spy = vi.spyOn(speakModule, "speak");
		const a = await firstPlayer(AI_A);
		const b = await firstPlayer(AI_B);
		await makeTrade({ tid: AI_A, pids: [a.pid] }, { tid: AI_B, pids: [b.pid] });
		for (const tid of [AI_A, AI_B]) {
			assert.deepEqual((await gmOf(tid)).memories, []);
		}
		const eids = spy.mock.calls.map(([input]) => input.eid).toSorted();
		const expected = [
			(await gmOf(AI_A)).eid,
			(await gmOf(AI_B)).eid,
		].toSorted();
		assert.deepEqual(eids, expected);
		for (const [input] of spy.mock.calls) {
			assert.isUndefined(input.toward);
		}
	});

	test("the facts name the acquired player and the pick sent", async () => {
		const spy = vi.spyOn(speakModule, "speak");
		const { theirs, mine, pick } = await userTradeWithAi(2, true);
		const [call] = spy.mock.calls;
		const { facts, toward, occasion } = call![0];
		assert.strictEqual(occasion, "tradeCompleted");
		assert.strictEqual(toward, "user");
		assert.strictEqual(facts.playerLastName, mine.lastName);
		assert.notStrictEqual(facts.playerLastName, theirs.lastName);
		const ordinals = [
			"first",
			"second",
			"third",
			"fourth",
			"fifth",
			"sixth",
			"seventh",
		];
		assert.strictEqual(facts.round, ordinals[pick!.round - 1]);
		assert.strictEqual(facts.pickSeason, String(pick!.season));
		assert.isUndefined(facts.partnerGmFirst);
	});

	test("the partner gm is named when the partner is an AI team", async () => {
		const spy = vi.spyOn(speakModule, "speak");
		const a = await firstPlayer(AI_A);
		const b = await firstPlayer(AI_B);
		await makeTrade({ tid: AI_A, pids: [a.pid] }, { tid: AI_B, pids: [b.pid] });
		const [gmA, gmB] = [await gmOf(AI_A), await gmOf(AI_B)];
		const callA = spy.mock.calls.find(([i]) => i.eid === gmA.eid)![0];
		assert.strictEqual(callA.facts.partnerGmFirst, gmB.firstName);
		assert.strictEqual(callA.facts.partnerGmLast, gmB.lastName);
	});

	test("undo removes the memory and the quote and leaves other quotes", async () => {
		const { undo } = await userTradeWithAi(3);
		const gm = await gmOf(AI_A);
		const eid = gm.memories[0]!.eventEid!;
		const quote = (eventEid: number) => ({
			season: 2016,
			week: 0,
			occasion: "tradeCompleted" as const,
			text: "x",
			frameIds: [],
			eventEid,
		});
		await updateExecutive(gm.eid, (row) => ({
			...row,
			quotes: [quote(eid), quote(eid + 100)],
		}));
		if (!undo) {
			throw new Error("the trade left no undo");
		}
		assert.isTrue(await undo());
		const after = (await idb.cache.executives.get(gm.eid))!;
		assert.deepEqual(after.memories, []);
		assert.deepEqual(
			after.quotes.map((q) => q.eventEid),
			[eid + 100],
		);
	});

	test("a hook that throws does not fail processTrade", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.spyOn(idb.cache.executives, "getAll").mockRejectedValue(
			new Error("down"),
		);
		const { mine, theirs } = await userTradeWithAi(2);
		const moved = await idb.cache.players.get(mine.pid);
		assert.strictEqual(moved!.tid, AI_A);
		assert.strictEqual((await idb.cache.players.get(theirs.pid))!.tid, USER);
	});

	test("processTrade without options still works and records no memory", async () => {
		await userTradeWithAi(undefined);
		assert.deepEqual((await gmOf(AI_A)).memories, []);
	});

	test("the hook never touches Math.random", async () => {
		const a = await firstPlayer(AI_A);
		const b = await firstPlayer(AI_B);
		const spy = vi.spyOn(Math, "random");
		const { executiveHooks } = await import("./index.ts");
		await executiveHooks.onTradeCompleted({
			eid: 9999,
			tids: [AI_A, AI_B],
			teams: [
				{
					assets: [
						{
							pid: b.pid,
							name: "x",
							contract: { amount: 1, exp: 2020 },
							ratingsIndex: 0,
							statsIndex: 0,
						},
					],
				},
				{
					assets: [
						{
							pid: a.pid,
							name: "x",
							contract: { amount: 1, exp: 2020 },
							ratingsIndex: 0,
							statsIndex: 0,
						},
					],
				},
			],
		});
		assert.strictEqual(spy.mock.calls.length, 0);
	});
});
