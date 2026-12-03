import { afterEach, assert, beforeEach, describe, test, vi } from "vitest";
import { PHASE } from "../../../../../common/constants.ts";
import type { EventBBGM } from "../../../../../common/types/events.ts";
import { mockIDBLeague, resetG } from "../../../../../test/helpers.ts";
import { idb } from "../../../../db/idb.ts";
import g from "../../../../util/g.ts";
import { clearSeasonFacts, loadSeasonFactsRange } from "./seasonFacts.ts";
import {
	KIT_SEASON,
	kitDraftEvent,
	kitOtherTid,
	kitReSignEvent,
	kitSigningEvent,
	kitTradeEvent,
	makeKitPlayer,
	setupKit,
} from "../../testing/evidenceKit.ts";

const FIRST_SEASON = KIT_SEASON - 3;
const NUM_SEASONS = KIT_SEASON - FIRST_SEASON + 1;
const TID = 1;

const players = () => [
	makeKitPlayer({ pid: 1, tid: TID }),
	makeKitPlayer({ pid: 2, tid: TID }),
	makeKitPlayer({ pid: 3, tid: kitOtherTid }),
];

const fixture = async () => {
	const [a, b, c] = players();
	await setupKit(
		[a!, b!, c!],
		[
			kitTradeEvent([kitOtherTid, TID], [a!], [c!], FIRST_SEASON + 1),
			kitSigningEvent(TID, b!, KIT_SEASON - 1, PHASE.FREE_AGENCY),
			kitSigningEvent(TID, a!, KIT_SEASON, PHASE.REGULAR_SEASON),
		],
	);
};

const load = () => loadSeasonFactsRange(FIRST_SEASON, KIT_SEASON);

const eventCalls = (spy: { mock: { calls: unknown[][] } }) =>
	spy.mock.calls.length;

let previousLid: number;

beforeEach(() => {
	previousLid = g.get("lid");
	resetG();
	g.setWithoutSavingToDB("season", KIT_SEASON);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	g.setWithoutSavingToDB("lid", 1);
	idb.league = mockIDBLeague();
	clearSeasonFacts();
});

afterEach(() => {
	vi.restoreAllMocks();
	idb.league = undefined as never;
	g.setWithoutSavingToDB("lid", previousLid);
});

describe("loadSeasonFactsRange", () => {
	test("returns one entry per season with its trades, signings and players", async () => {
		await fixture();
		const facts = await load();
		assert.deepStrictEqual(
			facts.map((f) => [f.season, f.events.map((e) => e.type)]),
			[
				[FIRST_SEASON, []],
				[FIRST_SEASON + 1, ["trade"]],
				[KIT_SEASON - 1, ["freeAgent"]],
				[KIT_SEASON, ["freeAgent"]],
			],
		);
		assert.deepStrictEqual(
			[...facts[1]!.players.keys()].toSorted((a, b) => a - b),
			[1, 3],
		);
	});

	test("keeps only the events and player fields the views use", async () => {
		await fixture();
		await idb.cache.events.add({
			type: "injured",
			tids: [TID],
			pids: [1],
			season: KIT_SEASON,
			text: "x",
		} as unknown as EventBBGM);
		const facts = await load();
		assert.deepStrictEqual(
			facts.flatMap((f) => f.events.map((e) => e.type)).toSorted(),
			["freeAgent", "freeAgent", "trade"],
		);
		assert.deepStrictEqual(Object.keys(facts[3]!.players.get(1)!).toSorted(), [
			"born",
			"draft",
			"firstName",
			"lastName",
			"pid",
			"ratings",
		]);
	});

	test("keeps draft picks and re-signs with the players they name", async () => {
		const [a, b, c] = players();
		await setupKit(
			[a!, b!, c!],
			[
				kitDraftEvent(TID, a!, KIT_SEASON),
				kitReSignEvent(TID, b!, KIT_SEASON - 1),
			],
		);
		const facts = await load();
		assert.deepStrictEqual(
			facts.flatMap((f) => f.events.map((e) => e.type)).toSorted(),
			["draft", "reSigned"],
		);
		assert.deepStrictEqual([...facts[3]!.players.keys()], [1]);
		assert.deepStrictEqual([...facts[2]!.players.keys()], [2]);
	});

	test("a second read of an unchanged league reads nothing", async () => {
		await fixture();
		await load();
		const events = vi.spyOn(idb.merged.events, "getAll");
		const found = vi.spyOn(idb.merged.players, "getAll");
		await load();
		assert.strictEqual(eventCalls(events), 0);
		assert.strictEqual(eventCalls(found), 0);
	});

	test("reads each season and all players once on the first read", async () => {
		await fixture();
		const events = vi.spyOn(idb.merged.events, "getAll");
		const found = vi.spyOn(idb.merged.players, "getAll");
		await load();
		assert.strictEqual(eventCalls(events), NUM_SEASONS);
		assert.strictEqual(eventCalls(found), 1);
	});

	test("a new event re-reads only the current season and only the new players", async () => {
		await fixture();
		await load();
		const fresh = makeKitPlayer({ pid: 9, tid: TID });
		await idb.cache.players.add(fresh);
		await idb.cache.events.add({
			...kitSigningEvent(TID, fresh, KIT_SEASON, PHASE.REGULAR_SEASON),
			eid: 5000,
		} as EventBBGM);
		const events = vi.spyOn(idb.merged.events, "getAll");
		const found = vi.spyOn(idb.merged.players, "getAll");
		const facts = await load();
		assert.deepStrictEqual(
			events.mock.calls.map(([selector]) => selector),
			[{ season: KIT_SEASON }],
		);
		assert.deepStrictEqual(
			found.mock.calls.map(([selector]) => selector),
			[{ pids: [9] }],
		);
		assert.deepStrictEqual(
			facts[3]!.events.map((e) => e.eid),
			[...facts[3]!.events.map((e) => e.eid).slice(0, -1), 5000],
		);
	});

	test("a season that has just ended is read again once, then kept", async () => {
		await fixture();
		await load();
		g.setWithoutSavingToDB("season", KIT_SEASON + 1);
		const events = vi.spyOn(idb.merged.events, "getAll");
		await loadSeasonFactsRange(KIT_SEASON, KIT_SEASON);
		await loadSeasonFactsRange(KIT_SEASON, KIT_SEASON);
		assert.strictEqual(eventCalls(events), 1);
	});
});

describe("invalidation", () => {
	test("clearing reads everything again", async () => {
		await fixture();
		await load();
		clearSeasonFacts();
		const events = vi.spyOn(idb.merged.events, "getAll");
		await load();
		assert.strictEqual(eventCalls(events), NUM_SEASONS);
	});

	test("a different cache, as after opening another league or importing over the same lid, reads everything again", async () => {
		await fixture();
		const before = await load();
		await fixture();
		const events = vi.spyOn(idb.merged.events, "getAll");
		const after = await load();
		assert.strictEqual(eventCalls(events), NUM_SEASONS);
		assert.notDeepEqual(
			after[1]!.events.map((e) => e.eid),
			before[1]!.events.map((e) => e.eid),
		);
	});

	test("a different lid reads everything again", async () => {
		await fixture();
		await load();
		g.setWithoutSavingToDB("lid", 2);
		const events = vi.spyOn(idb.merged.events, "getAll");
		await load();
		assert.strictEqual(eventCalls(events), NUM_SEASONS);
	});

	test("a read that was running when the memo was cleared does not fill it again", async () => {
		await fixture();
		const running = load();
		clearSeasonFacts();
		await running;
		await idb.cache.events.delete(
			(await idb.merged.events.getAll({ season: FIRST_SEASON + 1 }))[0]!.eid,
		);
		const after = await load();
		assert.deepStrictEqual(after[1]!.events, []);
	});
});
