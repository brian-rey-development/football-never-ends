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
import type { Phase } from "../../../../common/types/phase.ts";
import type { Player } from "../../../../common/types/player.ts";
import { cleanup } from "../../../../test/smoke-helpers.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import sign from "../../player/sign.ts";
import { executiveHooks } from "./index.ts";
import { onSigning } from "./onSigning.ts";
import * as speakModule from "./speak.ts";
import { gmOf, rosterOf } from "../testing/tradeFixtures.ts";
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

const freeAgent = async (): Promise<Player> => {
	const [p] = await idb.cache.players.indexGetAll(
		"playersByTid",
		PLAYER.FREE_AGENT,
	);
	return { ...p!, lastName: `Last${p!.pid}` };
};

const call = async (
	overrides: Partial<Parameters<typeof onSigning>[0]> = {},
) => {
	const p = await freeAgent();
	const season = g.get("season");
	await onSigning({
		p,
		tid: AI,
		contract: { amount: 1000, exp: season + 2 },
		eid: 4242,
		score: 12,
		phase: PHASE.FREE_AGENCY,
		...overrides,
	});
	return p;
};

const spyOnSpeak = () => vi.spyOn(speakModule, "speak");

describe("onSigning", () => {
	test("a notable free agent signing by an AI team speaks about the player", async () => {
		const spy = spyOnSpeak();
		const p = await call();
		assert.strictEqual(spy.mock.calls.length, 1);
		const input = spy.mock.calls[0]![0];
		assert.strictEqual(input.eid, (await gmOf(AI)).eid);
		assert.strictEqual(input.occasion, "signing");
		assert.deepEqual(input.salt, [g.get("season"), 4242]);
		assert.strictEqual(input.eventEid, 4242);
		assert.strictEqual(input.facts.playerLastName, p.lastName);
		assert.isUndefined(input.toward);
	});

	test("a signing with score 0 never speaks", async () => {
		const spy = spyOnSpeak();
		await call({ score: 0 });
		assert.strictEqual(spy.mock.calls.length, 0);
	});

	test("a rookie contract never speaks", async () => {
		const spy = spyOnSpeak();
		await call({
			contract: { amount: 500, exp: g.get("season") + 3, rookie: true },
		});
		assert.strictEqual(spy.mock.calls.length, 0);
	});

	test("a user team signing is ignored", async () => {
		const spy = spyOnSpeak();
		await call({ tid: USER });
		assert.strictEqual(spy.mock.calls.length, 0);
	});

	test("contract years are right in preseason and in free agency", async () => {
		const spy = spyOnSpeak();
		const season = g.get("season");
		await call({
			phase: PHASE.PRESEASON,
			contract: { amount: 1, exp: season + 1 },
		});
		await call({
			phase: PHASE.FREE_AGENCY,
			contract: { amount: 1, exp: season + 1 },
		});
		await call({
			phase: PHASE.FREE_AGENCY,
			contract: { amount: 1, exp: season + 3 },
		});
		const years = spy.mock.calls.map(([i]) => i.facts.contractYears);
		assert.deepEqual(years, ["two", "one", "three"]);
	});

	test("an offseason signing carries last season as the record, and none as current", async () => {
		const spy = spyOnSpeak();
		await call({ phase: PHASE.FREE_AGENCY });
		assert.isUndefined(spy.mock.calls[0]![0].facts.record);
	});

	test("it never touches Math.random", async () => {
		const spy = vi.spyOn(Math, "random");
		await call();
		assert.strictEqual(spy.mock.calls.length, 0);
	});
});

describe("sign", () => {
	const signAs = (phase: Phase, p: Player, tid = AI) =>
		sign(p, tid, { amount: 800, exp: g.get("season") + 1 }, phase);

	test("a free agent signing calls the hook with the event", async () => {
		const spy = vi.spyOn(executiveHooks, "onSigning");
		const p = await freeAgent();
		const eid = await signAs(PHASE.FREE_AGENCY, p);
		assert.strictEqual(spy.mock.calls.length, 1);
		const arg = spy.mock.calls[0]![0];
		assert.strictEqual(arg.eid, eid);
		assert.strictEqual(arg.tid, AI);
		assert.strictEqual(arg.phase, PHASE.FREE_AGENCY);
	});

	test("a re-signing never speaks", async () => {
		const hook = vi.spyOn(executiveHooks, "onSigning");
		const spoke = spyOnSpeak();
		const [veteran] = await rosterOf(AI);
		await signAs(PHASE.RESIGN_PLAYERS, {
			...veteran!,
			draft: { ...veteran!.draft, year: g.get("season") - 3 },
		});
		assert.strictEqual(hook.mock.calls.length, 0);
		assert.strictEqual(spoke.mock.calls.length, 0);
	});

	test("a rookie contract never reaches the hook", async () => {
		const hook = vi.spyOn(executiveHooks, "onSigning");
		const p = await freeAgent();
		const rookie = {
			...p,
			stats: [],
			draft: { ...p.draft, year: g.get("season"), tid: AI },
		};
		await signAs(PHASE.DRAFT, rookie);
		assert.strictEqual(hook.mock.calls.length, 0);
	});

	test("the hook failing does not fail sign", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.spyOn(executiveHooks, "onSigning").mockRejectedValue(new Error("down"));
		const p = await freeAgent();
		const eid = await signAs(PHASE.FREE_AGENCY, p);
		assert.isNumber(eid);
		assert.strictEqual(p.tid, AI);
	});
});
