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
import { PHASE, PLAYER } from "../../../../common/constants.ts";
import { defaultGameAttributes } from "../../../../common/defaultGameAttributes.ts";
import { cleanup } from "../../../../test/smoke-helpers.ts";
import type { Player } from "../../../../common/types/player.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { ValueChangeCalculator } from "../../team/ValueChangeCalculator.ts";
import newPhaseAfterDraft from "../../phase/newPhaseAfterDraft.ts";
import newPhaseAfterTradeDeadline from "../../phase/newPhaseAfterTradeDeadline.ts";
import newPhaseBeforeDraft from "../../phase/newPhaseBeforeDraft.ts";
import sign from "../../player/sign.ts";
import propose from "../../trade/propose.ts";
import { executiveHooks } from "./index.ts";
import { cheapestOf, makeTrade } from "../testing/tradeFixtures.ts";
import { freshExecutives, openTestLeague } from "../testing/testLeague.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";

const USER = 0;
const AI = 1;

let rosters: Player[] = [];

beforeAll(async () => {
	await openTestLeague();
	rosters = structuredClone(await idb.cache.players.getAll());
}, LEAGUE_SETUP_TIMEOUT_MS);
afterAll(cleanup);

// A trade and a signing change the rosters, and a proposal is refused once a roster is over its limit
beforeEach(async () => {
	await idb.cache.players.clear();
	await idb.cache.players.putAll(structuredClone(rosters));
	g.setWithoutSavingToDB(
		"executiveQuoteUsage",
		defaultGameAttributes.executiveQuoteUsage,
	);
	await freshExecutives();
});

afterEach(() => {
	vi.restoreAllMocks();
});

const breakStore = () => {
	vi.spyOn(console, "error").mockImplementation(() => {});
	const down = () => Promise.reject(new Error("store down"));
	vi.spyOn(idb.cache.executives, "getAll").mockImplementation(down);
	vi.spyOn(idb.cache.executives, "get").mockImplementation(down);
	vi.spyOn(idb.cache.executives, "put").mockImplementation(down);
};

const stage = async () => {
	const mine = await cheapestOf(USER);
	const theirs = await cheapestOf(AI);
	return { mine, theirs };
};

const stagedProposal = async (dv: number) => {
	const { mine, theirs } = await stage();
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
				tid: AI,
				pids: [theirs.pid],
				dpids: [],
				pidsExcluded: [],
				dpidsExcluded: [],
			},
		],
	});
	vi.spyOn(ValueChangeCalculator.prototype, "evaluate").mockResolvedValue(dv);
};

const proposeResult = async () => {
	const { accepted, message } = await propose();
	return { accepted, message };
};

describe("an unreachable executive store never changes what the engine returns", () => {
	test("propose rejects the same way", async () => {
		await stagedProposal(-8);
		const healthy = await proposeResult();
		await stagedProposal(-8);
		breakStore();
		assert.deepEqual(await proposeResult(), healthy);
	});

	test("propose accepts the same way", async () => {
		await stagedProposal(6);
		breakStore();
		const result = await proposeResult();
		assert.isTrue(result.accepted);
	});

	test("processTrade still saves the trade and returns its undo", async () => {
		const { mine, theirs } = await stage();
		breakStore();
		const undo = await makeTrade(
			{ tid: USER, pids: [mine.pid] },
			{ tid: AI, pids: [theirs.pid] },
			{ dv: 2 },
		);
		assert.isFunction(undo);
		assert.strictEqual((await idb.cache.players.get(mine.pid))!.tid, AI);
	});

	test("sign still signs and returns the event", async () => {
		const [p] = await idb.cache.players.indexGetAll(
			"playersByTid",
			PLAYER.FREE_AGENT,
		);
		breakStore();
		const eid = await sign(
			p!,
			AI,
			{ amount: 800, exp: g.get("season") + 1 },
			PHASE.FREE_AGENCY,
		);
		assert.isNumber(eid);
		assert.strictEqual(p!.tid, AI);
		await idb.cache.players.put(p!);
	});

	test("the phase changes after the draft and the deadline return what they returned", async () => {
		const healthy = {
			afterDraft: await newPhaseAfterDraft(),
			afterDeadline: await newPhaseAfterTradeDeadline(),
		};
		breakStore();
		assert.deepEqual(await newPhaseAfterDraft(), healthy.afterDraft);
		assert.deepEqual(await newPhaseAfterTradeDeadline(), healthy.afterDeadline);
	});

	test("the phase change before the draft stops when the season review cannot read the store", async () => {
		breakStore();
		let thrown: unknown;
		await newPhaseBeforeDraft({}).catch((error: unknown) => {
			thrown = error;
		});
		assert.instanceOf(thrown, Error);
		assert.strictEqual((thrown as Error).message, "store down");
	});

	test("the engine calls only the nine known hooks", () => {
		assert.deepEqual(
			Object.keys(executiveHooks).toSorted(),
			[
				"advanceDay",
				"onDraftComplete",
				"onSeasonEnd",
				"onSeasonReview",
				"onSigning",
				"onTradeCompleted",
				"onTradeDeadline",
				"onTradeRejected",
				"onTradeUndone",
			].toSorted(),
		);
	});
});
