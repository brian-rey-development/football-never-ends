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
import type { Player } from "../../../../common/types/player.ts";
import { cleanup } from "../../../../test/smoke-helpers.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { QUOTE_FRAMES } from "../text/quotes/frames.ts";
import { advanceDay, resetDayCursors } from "./advanceDay.ts";
import { speak } from "./speak.ts";
import { gmOf, makeTrade, rosterOf } from "../testing/tradeFixtures.ts";
import { freshExecutives, openTestLeague } from "../testing/testLeague.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";

const USER = 0;
const AI = 1;

let basePhase: Phase;
let baseSeason: number;
let basePlayers: Player[];

beforeAll(async () => {
	await openTestLeague();
	basePhase = g.get("phase");
	baseSeason = g.get("season");
	basePlayers = structuredClone(await idb.cache.players.getAll());
}, LEAGUE_SETUP_TIMEOUT_MS);
afterAll(cleanup);

// Tests trade, injure and develop players, so each one starts from the rosters the league opened with, whichever test ran before it
const restorePlayers = async () => {
	for (const p of basePlayers) {
		await idb.cache.players.put(structuredClone(p));
	}
};

beforeEach(async () => {
	await restorePlayers();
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
	g.setWithoutSavingToDB("season", baseSeason);
	resetDayCursors();
});

const userTrade = async () => {
	const mine = (await rosterOf(USER))[0]!;
	const theirs = (await rosterOf(AI))[0]!;
	await makeTrade(
		{ tid: USER, pids: [mine.pid] },
		{ tid: AI, pids: [theirs.pid] },
		{ dv: 3 },
	);
	return { mine, theirs };
};

const change = async (pid: number, edit: (p: Player) => Player) => {
	const p = (await idb.cache.players.get(pid))!;
	await idb.cache.players.put(edit(p));
};

const memories = async () => (await gmOf(AI)).memories;

describe("advanceDay follow-ups", () => {
	test("a user trade arms the watch and each game day counts one week", async () => {
		await userTrade();
		assert.strictEqual((await memories())[0]!.follow!.weeksLeft, 4);
		await advanceDay();
		assert.strictEqual((await memories())[0]!.follow!.weeksLeft, 3);
		await advanceDay();
		assert.strictEqual((await memories())[0]!.follow!.weeksLeft, 2);
	});

	test("a serious injury after a user trade makes the next quote an aftermath quote", async () => {
		const { mine } = await userTrade();
		await change(mine.pid, (p) => ({
			...p,
			injury: { type: "Torn ACL", gamesRemaining: 10 },
		}));
		await advanceDay();
		const injured = (await memories()).find(
			(m) => m.kind === "injuredAfterTrade",
		);
		assert.strictEqual(injured!.aftermath, "the torn ACL");
		assert.isUndefined(injured!.quoted);

		const gm = await gmOf(AI);
		let quote;
		for (let i = 0; i < 40 && quote === undefined; i++) {
			g.setWithoutSavingToDB(
				"executiveQuoteUsage",
				defaultGameAttributes.executiveQuoteUsage,
			);
			quote = await speak({
				eid: gm.eid,
				occasion: "signing",
				facts: { playerName: "Al Smith", playerLastName: "Smith" },
				salt: [g.get("season"), 900 + i],
				week: 3,
			});
		}
		const lead = QUOTE_FRAMES.find((f) => f.id === quote!.frameIds[0]);
		assert.strictEqual(lead!.intent, "aftermath");
		const after = (await memories()).find(
			(m) => m.kind === "injuredAfterTrade",
		);
		assert.isTrue(after!.quoted);
	});

	test("a day with nothing to follow reads nothing after the first", async () => {
		await advanceDay();
		const executives = vi.spyOn(idb.cache.executives, "getAll");
		const players = vi.spyOn(idb.cache.players, "get");
		await advanceDay();
		await advanceDay();
		assert.strictEqual(executives.mock.calls.length, 0);
		assert.strictEqual(players.mock.calls.length, 0);
	});

	test("the watch is learned from the store after a reload", async () => {
		await userTrade();
		resetDayCursors();
		await advanceDay();
		assert.strictEqual((await memories())[0]!.follow!.weeksLeft, 3);
	});

	test("outperformance is checked on the first regular-season day of the next season", async () => {
		const { theirs } = await userTrade();
		const [memory] = await memories();
		const baseline = memory!.follow!.sent[0]!.ovr;
		assert.strictEqual(memory!.follow!.sent[0]!.pid, theirs.pid);
		await change(theirs.pid, (p) => {
			p.ratings.at(-1)!.ovr = baseline + 10;
			return p;
		});
		g.setWithoutSavingToDB("season", baseSeason + 1);
		await advanceDay();
		const list = await memories();
		const found = list.find((m) => m.kind === "outperformedAfterTrade");
		assert.strictEqual(found!.valence, -0.3);
		assert.isUndefined(list.find((m) => m.kind === "trade")!.follow);
	});

	test("it never touches Math.random", async () => {
		await userTrade();
		const spy = vi.spyOn(Math, "random");
		await advanceDay();
		assert.strictEqual(spy.mock.calls.length, 0);
	});
});
