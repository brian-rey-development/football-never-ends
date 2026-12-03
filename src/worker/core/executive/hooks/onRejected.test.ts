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
import { ValueChangeCalculator } from "../../team/ValueChangeCalculator.ts";
import propose from "../../trade/propose.ts";
import { currentRelationship } from "../testing/relationshipForTest.ts";
import { executiveHooks } from "./index.ts";
import { onTradeRejected } from "./onRejected.ts";
import { cheapestOf, gmOf } from "../testing/tradeFixtures.ts";
import { freshExecutives, openTestLeague } from "../testing/testLeague.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";

const USER = 0;
const AI = 1;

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

const stageTrade = async (otherTid = AI) => {
	const mine = await cheapestOf(USER);
	const theirs = await cheapestOf(otherTid);
	await idb.cache.trade.put({
		rid: 0,
		teams: [
			{
				tid: USER,
				pids: [mine.pid],
				dpids: [],
				pidsExcluded: [],
				dpidsExcluded: [],
			},
			{
				tid: otherTid,
				pids: [theirs.pid],
				dpids: [],
				pidsExcluded: [],
				dpidsExcluded: [],
			},
		],
	});
};

const withDv = (dv: number) =>
	vi.spyOn(ValueChangeCalculator.prototype, "evaluate").mockResolvedValue(dv);

const memories = async () => (await gmOf(AI)).memories;

describe("onTradeRejected", () => {
	test("a close rejection records a faint memory and an insulting one a strong memory", async () => {
		await onTradeRejected({ aiTid: AI, dv: -1 });
		const [close] = await memories();
		assert.strictEqual(close!.kind, "rejectedOffer");
		assert.closeTo(close!.intensity, 0.05, 1e-9);
		assert.closeTo(close!.valence, -0.1, 1e-9);
		assert.deepEqual(close!.pids, []);
		assert.deepEqual(close!.dpids, []);
		await freshExecutives();
		await onTradeRejected({ aiTid: AI, dv: -8 });
		const [insult] = await memories();
		assert.closeTo(insult!.intensity, 0.25, 1e-9);
		assert.closeTo(insult!.valence, -0.8, 1e-9);
	});

	test("the insult threshold is dv of -5", async () => {
		await onTradeRejected({ aiTid: AI, dv: -5 });
		assert.closeTo((await memories())[0]!.intensity, 0.25, 1e-9);
		await freshExecutives();
		await onTradeRejected({ aiTid: AI, dv: -4.9 });
		assert.closeTo((await memories())[0]!.intensity, 0.05, 1e-9);
	});

	test("30 insulting proposals in one week leave relationship cold but intensity at most 1", async () => {
		for (let i = 0; i < 30; i++) {
			await onTradeRejected({ aiTid: AI, dv: -20 });
		}
		const list = await memories();
		assert.strictEqual(list.length, 1);
		assert.isAtMost(list[0]!.intensity, 1);
		assert.isAbove(list[0]!.intensity, 0.9);
		const rel = await currentRelationship(AI);
		assert.isBelow(rel!, -0.4);
	});

	test("a team without a GM records nothing", async () => {
		await onTradeRejected({ aiTid: USER, dv: -8 });
		assert.deepEqual(await memories(), []);
	});

	test("it never touches Math.random", async () => {
		const spy = vi.spyOn(Math, "random");
		await onTradeRejected({ aiTid: AI, dv: -8 });
		assert.strictEqual(spy.mock.calls.length, 0);
	});
});

describe("propose", () => {
	const proposed = async (dv: number) => {
		await stageTrade();
		withDv(dv);
		const result = await propose();
		return { accepted: result.accepted, message: result.message };
	};

	test("propose still returns the same message and accepted flag for the three tiers", async () => {
		assert.deepEqual(await proposed(-1), {
			accepted: false,
			message: 'Trade rejected! "Close, but not quite good enough."',
		});
		assert.deepEqual(await proposed(-3), {
			accepted: false,
			message: `Trade rejected! "That's not a good deal for me."`,
		});
		assert.deepEqual(await proposed(-8), {
			accepted: false,
			message: 'Trade rejected! "What, are you crazy?!"',
		});
	});

	test("a rejected proposal reaches the memory", async () => {
		await proposed(-8);
		const [memory] = await memories();
		assert.strictEqual(memory!.kind, "rejectedOffer");
		assert.closeTo(memory!.intensity, 0.25, 1e-9);
	});

	test("an accepted proposal passes dv on as a trade memory, not a rejection", async () => {
		const result = await proposed(6);
		assert.isTrue(result.accepted);
		const list = await memories();
		assert.deepEqual(
			list.map((m) => m.kind),
			["trade"],
		);
		assert.closeTo(list[0]!.valence, 0.6, 1e-9);
	});

	test("forced trades record nothing as a rejection", async () => {
		await stageTrade();
		withDv(-8);
		const result = await propose(true);
		assert.isTrue(result.accepted);
		const list = await memories();
		assert.isFalse(list.some((m) => m.kind === "rejectedOffer"));
	});

	describe("in multi-team mode", () => {
		const SECOND_USER_TID = 2;

		beforeEach(() => {
			g.setWithoutSavingToDB("userTids", [USER, SECOND_USER_TID]);
		});

		afterEach(() => {
			g.setWithoutSavingToDB("userTids", [USER]);
		});

		test("a rejection from the user's other team is not a rejection by an AI GM", async () => {
			const hook = vi.spyOn(executiveHooks, "onTradeRejected");
			await stageTrade(SECOND_USER_TID);
			withDv(-8);
			await propose();
			assert.strictEqual(hook.mock.calls.length, 0);
			assert.deepEqual((await gmOf(SECOND_USER_TID)).memories, []);
		});

		test("a rejection from an AI team still reaches its GM", async () => {
			const hook = vi.spyOn(executiveHooks, "onTradeRejected");
			await proposed(-8);
			assert.deepEqual(
				hook.mock.calls.map(([input]) => input.aiTid),
				[AI],
			);
			assert.strictEqual((await memories()).length, 1);
		});
	});

	test("the hook failing does not change the response", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.spyOn(idb.cache.executives, "getAll").mockRejectedValue(
			new Error("down"),
		);
		const result = await proposed(-8);
		assert.deepEqual(result, {
			accepted: false,
			message: 'Trade rejected! "What, are you crazy?!"',
		});
	});
});
