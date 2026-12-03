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
import type { Player } from "../../../../common/types/player.ts";
import { cleanup } from "../../../../test/smoke-helpers.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import newPhaseAfterDraft from "../../phase/newPhaseAfterDraft.ts";
import { onDraftComplete } from "./onDraft.ts";
import * as speakModule from "./speak.ts";
import { gmOf, rosterOf } from "../testing/tradeFixtures.ts";
import { freshExecutives, openTestLeague } from "../testing/testLeague.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";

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

const originals = new Map<number, Player>();

afterEach(async () => {
	vi.restoreAllMocks();
	await idb.cache.players.putAll([...originals.values()]);
	originals.clear();
});

const draftee = async (
	tid: number,
	index: number,
	{
		round,
		pickNum,
		draftTid = tid,
	}: { round: number; pickNum: number; draftTid?: number },
): Promise<Player> => {
	const p = (await rosterOf(tid))[index]!;
	originals.set(p.pid, originals.get(p.pid) ?? p);
	const drafted: Player = {
		...p,
		lastName: `Last${p.pid}`,
		draft: { ...p.draft, year: g.get("season"), tid: draftTid, round },
		transactions: [
			{
				season: g.get("season"),
				phase: PHASE.DRAFT,
				tid: draftTid,
				type: "draft",
				pickNum,
			},
		],
	};
	await idb.cache.players.put(drafted);
	return drafted;
};

const callsFor = (
	spy: { mock: { calls: [speakModule.SpeakInput][] } },
	eid: number,
) =>
	spy.mock.calls.map(([input]) => input).filter((input) => input.eid === eid);

describe("onDraftComplete", () => {
	test("each GM speaks about his own earliest pick", async () => {
		const spy = vi.spyOn(speakModule, "speak");
		await draftee(AI_A, 0, { round: 3, pickNum: 80 });
		const early = await draftee(AI_A, 1, { round: 1, pickNum: 12 });
		await draftee(AI_B, 0, { round: 2, pickNum: 40 });
		await onDraftComplete();
		const [forA] = callsFor(spy, (await gmOf(AI_A)).eid);
		assert.strictEqual(forA!.occasion, "draftNight");
		assert.strictEqual(forA!.facts.playerLastName, early.lastName);
		assert.strictEqual(forA!.facts.round, "first");
		assert.strictEqual(forA!.facts.pickNumber, "12");
		assert.strictEqual(forA!.facts.pickSeason, String(g.get("season")));
		assert.deepEqual(forA!.salt, [g.get("season")]);
		assert.strictEqual(forA!.week, 23);
		const [forB] = callsFor(spy, (await gmOf(AI_B)).eid);
		assert.strictEqual(forB!.facts.pickNumber, "40");
	});

	test("a GM with no picks does not speak", async () => {
		const spy = vi.spyOn(speakModule, "speak");
		await draftee(AI_A, 0, { round: 1, pickNum: 3 });
		await onDraftComplete();
		assert.strictEqual(callsFor(spy, (await gmOf(AI_B)).eid).length, 0);
		assert.strictEqual(spy.mock.calls.length, 1);
	});

	test("a traded-away draftee is not used", async () => {
		const spy = vi.spyOn(speakModule, "speak");
		await draftee(AI_A, 0, { round: 1, pickNum: 3, draftTid: AI_B });
		await onDraftComplete();
		assert.strictEqual(spy.mock.calls.length, 0);
	});

	test("last season's draftees are not used", async () => {
		const spy = vi.spyOn(speakModule, "speak");
		const p = await draftee(AI_A, 0, { round: 1, pickNum: 3 });
		await idb.cache.players.put({
			...p,
			draft: { ...p.draft, year: g.get("season") - 1 },
		});
		await onDraftComplete();
		assert.strictEqual(spy.mock.calls.length, 0);
	});

	test("it never touches Math.random", async () => {
		await draftee(AI_A, 0, { round: 1, pickNum: 3 });
		const spy = vi.spyOn(Math, "random");
		await onDraftComplete();
		assert.strictEqual(spy.mock.calls.length, 0);
	});
});

describe("newPhaseAfterDraft", () => {
	test("the hook failing does not break the phase change", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.spyOn(idb.cache.executives, "getAll").mockRejectedValue(
			new Error("down"),
		);
		const result = await newPhaseAfterDraft();
		assert.deepEqual(result, { updateEvents: ["playerMovement"] });
	});

	test("the phase change runs the hook", async () => {
		await draftee(AI_A, 0, { round: 1, pickNum: 3 });
		const spy = vi.spyOn(speakModule, "speak");
		await newPhaseAfterDraft();
		assert.strictEqual(spy.mock.calls.length, 1);
	});
});
