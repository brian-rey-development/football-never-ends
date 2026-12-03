import { hash32 } from "@fne/kernel";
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
import type {
	Executive,
	ExecutiveMemory,
} from "../../../../common/executiveTypes.ts";
import { cleanup } from "../../../../test/smoke-helpers.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { QUOTE_FRAMES } from "../text/quotes/frames.ts";
import { QUOTE_CHANCE } from "../text/quotes/generate.ts";
import { executiveRng } from "../kernel/rng.ts";
import { freshExecutives, openTestLeague } from "../testing/testLeague.ts";
import { MAX_STORED_QUOTES, OCCASION_CODE, speak } from "./speak.ts";
import { updateExecutive } from "../kernel/store.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";

const WEEK = 3;
const FACTS = {
	playerName: "Ty Okafor",
	playerLastName: "Okafor",
	playerAge: "24",
	position: "WR",
	teamRegion: "Denver",
	partnerRegion: "Seattle",
	partnerGmFirst: "Dana",
	partnerGmLast: "Reyes",
	record: "5-2",
	recordLastSeason: "9-8",
};

let gms: Executive[];

beforeAll(openTestLeague, LEAGUE_SETUP_TIMEOUT_MS);
afterAll(cleanup);

beforeEach(async () => {
	g.setWithoutSavingToDB(
		"executiveQuoteUsage",
		defaultGameAttributes.executiveQuoteUsage,
	);
	gms = await freshExecutives();
});

afterEach(() => {
	vi.restoreAllMocks();
});

const resetUsage = () =>
	g.setWithoutSavingToDB(
		"executiveQuoteUsage",
		defaultGameAttributes.executiveQuoteUsage,
	);

const say = (eid: number, salt: number[], extra = {}) =>
	speak({
		eid,
		occasion: "tradeCompleted",
		facts: FACTS,
		salt,
		week: WEEK,
		...extra,
	});

const rollOf = (eid: number, salt: readonly number[]) =>
	executiveRng(
		g.get("scoutingSeed"),
		hash32([eid, OCCASION_CODE.tradeCompleted, ...salt]),
		"quotes",
	)();

const saltWhere = (eid: number, wantsQuote: boolean) => {
	for (let i = 1; i < 1000; i++) {
		const salt = [g.get("season"), i];
		if (rollOf(eid, salt) < QUOTE_CHANCE.tradeCompleted === wantsQuote) {
			return salt;
		}
	}
	throw new Error("no salt found");
};

const storedQuotes = async (eid: number) =>
	(await idb.cache.executives.get(eid))!.quotes;

test("occasion codes are frozen", () => {
	assert.deepEqual(OCCASION_CODE, {
		tradeCompleted: 1,
		draftNight: 2,
		tradeDeadline: 3,
		seasonEnd: 4,
		signing: 5,
	});
});

describe("determinism", () => {
	test("never consumes Math.random", async () => {
		const spy = vi.spyOn(Math, "random");
		for (let i = 0; i < 200; i++) {
			resetUsage();
			await say(gms[i % gms.length]!.eid, [2030, i]);
		}
		assert.strictEqual(spy.mock.calls.length, 0);
	});

	test("same inputs give the same quote after a simulated reload", async () => {
		const gm = gms[0]!;
		const salt = saltWhere(gm.eid, true);
		const first = await say(gm.eid, salt);
		assert.isDefined(first);
		resetUsage();
		await updateExecutive(gm.eid, (row) => ({ ...row, quotes: [] }));
		const second = await say(gm.eid, salt);
		assert.strictEqual(second!.text, first!.text);
		assert.deepEqual(second!.frameIds, first!.frameIds);
	});

	test("different event eids give different streams", async () => {
		const gm = gms[0]!;
		let spoken = 0;
		const total = 200;
		for (let i = 0; i < total; i++) {
			resetUsage();
			if ((await say(gm.eid, [2030, 1000 + i])) !== undefined) {
				spoken += 1;
			}
		}
		const share = spoken / total;
		assert.isAbove(share, 0.5);
		assert.isBelow(share, 0.7);
	});
});

describe("storage", () => {
	test("stored quotes are capped at the newest 40", async () => {
		const gm = gms[0]!;
		let made = 0;
		for (let i = 0; i < 80 && made < MAX_STORED_QUOTES + 5; i++) {
			resetUsage();
			if (
				(await say(gm.eid, [2030, 2000 + i], { eventEid: i })) !== undefined
			) {
				made += 1;
			}
		}
		const stored = await storedQuotes(gm.eid);
		assert.strictEqual(stored.length, MAX_STORED_QUOTES);
		assert.strictEqual(stored.at(-1)!.eventEid! >= made - 1, true);
	});

	test("a stored quote carries the occasion, week and event", async () => {
		const gm = gms[0]!;
		const quote = await say(gm.eid, saltWhere(gm.eid, true), { eventEid: 77 });
		const [stored] = await storedQuotes(gm.eid);
		assert.deepEqual(stored, quote);
		assert.strictEqual(stored!.occasion, "tradeCompleted");
		assert.strictEqual(stored!.week, WEEK);
		assert.strictEqual(stored!.season, g.get("season"));
		assert.strictEqual(stored!.eventEid, 77);
	});

	test("usage persists, so a second GM cannot repeat the first GM's frame in the same week", async () => {
		const seen: string[] = [];
		for (const [i, gm] of gms.slice(0, 12).entries()) {
			const quote = await say(gm.eid, [2030, 3000 + i]);
			seen.push(
				...(quote?.frameIds ?? []).filter((id) => !id.startsWith("tic.")),
			);
		}
		assert.isAbove(seen.length, 6);
		assert.strictEqual(new Set(seen).size, seen.length);
	});

	test("a failed generation writes nothing", async () => {
		const gm = gms[0]!;
		const before = g.get("executiveQuoteUsage");
		const quote = await say(gm.eid, saltWhere(gm.eid, false));
		assert.isUndefined(quote);
		assert.deepEqual(await storedQuotes(gm.eid), []);
		assert.strictEqual(g.get("executiveQuoteUsage"), before);
	});

	test("an unknown executive is ignored", async () => {
		assert.isUndefined(await say(987654, [2030, 1]));
	});
});

const injury = (pid: number): ExecutiveMemory => ({
	kind: "injuredAfterTrade",
	season: g.get("season"),
	week: WEEK,
	intensity: 0.6,
	valence: -0.4,
	pids: [pid],
	dpids: [],
	aftermath: "the torn ACL",
});

describe("aftermath", () => {
	test("an aftermath memory replaces the facts and is marked quoted only when a quote is produced", async () => {
		const gm = gms[0]!;
		const [p] = await idb.cache.players.indexGetAll("playersByTid", 3);
		await updateExecutive(gm.eid, (row) => ({
			...row,
			memories: [injury(p!.pid)],
		}));
		const none = await say(gm.eid, saltWhere(gm.eid, false));
		assert.isUndefined(none);
		const unmarked = (await idb.cache.executives.get(gm.eid))!.memories[0]!;
		assert.isUndefined(unmarked.quoted);

		const quote = await say(gm.eid, saltWhere(gm.eid, true));
		assert.isDefined(quote);
		const lead = QUOTE_FRAMES.find((f) => f.id === quote!.frameIds[0]);
		assert.strictEqual(lead!.intent, "aftermath");
		assert.include(quote!.text, p!.lastName);
		const marked = (await idb.cache.executives.get(gm.eid))!.memories[0]!;
		assert.isTrue(marked.quoted);

		resetUsage();
		const next = await say(
			gm.eid,
			saltWhere(gm.eid, true).map((v) => v + 1),
		);
		const nextLead = QUOTE_FRAMES.find((f) => f.id === next?.frameIds[0]);
		assert.notStrictEqual(nextLead?.intent, "aftermath");
	});

	test("a faded aftermath memory does not replace the facts", async () => {
		const gm = gms[0]!;
		const [p] = await idb.cache.players.indexGetAll("playersByTid", 3);
		await updateExecutive(gm.eid, (row) => ({
			...row,
			memories: [{ ...injury(p!.pid), intensity: 0.1 }],
		}));
		const quote = await say(gm.eid, saltWhere(gm.eid, true));
		const lead = QUOTE_FRAMES.find((f) => f.id === quote!.frameIds[0]);
		assert.notStrictEqual(lead!.intent, "aftermath");
	});
});

describe("relationship", () => {
	const memoryWith = (valence: number): ExecutiveMemory => ({
		kind: "rejectedOffer",
		season: g.get("season"),
		week: WEEK,
		intensity: 0.9,
		valence,
		pids: [],
		dpids: [],
	});

	const tonesFor = async (valence: number) => {
		const gm = gms[1]!;
		await updateExecutive(gm.eid, (row) => ({
			...row,
			memories: [memoryWith(valence)],
		}));
		const tones: (string | undefined)[] = [];
		for (let i = 0; i < 60; i++) {
			resetUsage();
			const quote = await say(gm.eid, [2030, 4000 + i], { toward: "user" });
			for (const id of quote?.frameIds ?? []) {
				tones.push(QUOTE_FRAMES.find((f) => f.id === id)?.tone);
			}
		}
		return tones;
	};

	test("toward user passes a relationship that changes the tone band", async () => {
		const cold = await tonesFor(-1);
		assert.isAbove(cold.filter((t) => t === "cold").length, 0);
		assert.strictEqual(cold.filter((t) => t === "warm").length, 0);
		const warm = await tonesFor(1);
		assert.isAbove(warm.filter((t) => t === "warm").length, 0);
		assert.strictEqual(warm.filter((t) => t === "cold").length, 0);
	});

	test("without toward the memories are not consulted", async () => {
		const cold = await tonesFor(-1);
		assert.isAbove(cold.length, 0);
		const gm = gms[1]!;
		const tones: (string | undefined)[] = [];
		for (let i = 0; i < 60; i++) {
			resetUsage();
			const quote = await say(gm.eid, [2030, 5000 + i]);
			for (const id of quote?.frameIds ?? []) {
				tones.push(QUOTE_FRAMES.find((f) => f.id === id)?.tone);
			}
		}
		assert.strictEqual(tones.filter((t) => t === "cold").length, 0);
	});
});
