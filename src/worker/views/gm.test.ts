import { makeOwner } from "../../test/gmFixtures.ts";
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
import type { EventBBGM } from "../../common/types/events.ts";
import type { GmExecutive } from "../../common/executiveTypes.ts";
import { cleanup } from "../../test/smoke-helpers.ts";
import { EVIDENCE_KEYS } from "../../common/executiveEvidenceKeys.ts";
import {
	assertNoHiddenFields,
	HIDDEN_KEYS,
	sentinelsFor,
} from "../core/executive/testing/assertNoHiddenFields.ts";
import {
	createFootballLeague,
	currentExecutives,
	plantSentinels,
} from "../core/executive/testing/footballLeagueFixture.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import gmView from "./gm.ts";
import { getGmStrategy } from "./gmStrategy.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../test/timeouts.ts";
import { resetExecutiveState } from "../core/executive/index.ts";

const NUM_AI_GMS = 31;
const GONE_DPID = 9_999_999;
const RELATIONSHIP_KEYS = [
	"dpids",
	"injury",
	"kind",
	"picks",
	"pids",
	"players",
	"season",
	"week",
];

// The view returns a union, so the tests read named fields from a loose shape
type Payload = Record<string, any>;
const load = async (
	eid: number,
	events: string[] = ["firstRun"],
	prevInputs?: { eid: number },
) =>
	(await gmView.load({
		inputs: { eid },
		updateEvents: new Set(events as never),
		prevInputs,
		prevOutput: {},
		conditions: {},
	})) as Payload | undefined;

let planted: GmExecutive[];
let plain: GmExecutive;

const addTrade = async (tid: number) => {
	const roster = await idb.cache.players.indexGetAll("playersByTid", tid);
	const got = roster[0]!;
	const event = {
		type: "trade",
		pids: [got.pid],
		dpids: [],
		tids: [0, tid],
		season: g.get("season"),
		phase: g.get("phase"),
		teams: [
			{
				assets: [
					{ dpid: 1, season: g.get("season"), round: 1, originalTid: tid },
				],
			},
			{
				assets: [
					{
						pid: got.pid,
						name: `${got.firstName} ${got.lastName}`,
						contract: { amount: 1, exp: g.get("season") },
						ratingsIndex: got.ratings.length - 1,
						statsIndex: 0,
					},
				],
			},
		],
	};
	await idb.cache.events.add(event as unknown as EventBBGM);
};

beforeAll(async () => {
	await createFootballLeague();
	planted = await plantSentinels();
	plain = (await currentExecutives()).at(-1)!;
	await addTrade(planted[0]!.tenures[0]!.tid);
}, LEAGUE_SETUP_TIMEOUT_MS);

afterAll(cleanup);

beforeEach(() => {
	resetExecutiveState();
});

afterEach(() => {
	g.setWithoutSavingToDB("godMode", false);
	vi.restoreAllMocks();
});

describe("gm, the privacy contract", () => {
	test("god mode off, the whole payload passes assertNoHiddenFields", async () => {
		const sentinels = sentinelsFor(await currentExecutives());
		for (const gm of [...planted, plain]) {
			const payload = (await load(gm.eid))!;
			assert.isFalse(payload.godMode);
			assert.notProperty(payload, "hidden");
			assertNoHiddenFields(payload, sentinels);
		}
	});

	test("god mode on, the sentinels appear only under hidden", async () => {
		g.setWithoutSavingToDB("godMode", true);
		const gm = planted[0]!;
		const sentinels = sentinelsFor([gm]);
		const { hidden, ...rest } = (await load(gm.eid))!;
		assertNoHiddenFields(rest, sentinels);
		assert.strictEqual(hidden.archetype, gm.archetype);
		assert.deepStrictEqual(hidden.traits, gm.traits);
		assert.throws(() => assertNoHiddenFields(hidden, sentinels));
	});

	test("god mode changes nothing outside hidden", async () => {
		const gm = planted[1]!;
		const off = (await load(gm.eid))!;
		g.setWithoutSavingToDB("godMode", true);
		const { hidden: _hidden, ...on } = (await load(gm.eid))!;
		assert.deepStrictEqual({ ...on, godMode: false }, off);
	});

	test("relationship rows have no valence, intensity or outcome fields", async () => {
		const { relationship } = (await load(planted[0]!.eid))!;
		assert.strictEqual(relationship.rows.length, 4);
		for (const row of relationship.rows) {
			assert.isTrue(
				Object.keys(row).every((key) => RELATIONSHIP_KEYS.includes(key)),
			);
		}
	});

	test("quotes expose text, season, week and occasion only", async () => {
		const { overview } = (await load(planted[0]!.eid))!;
		assert.strictEqual(overview.quotes.length, 2);
		for (const quote of overview.quotes) {
			assert.deepStrictEqual(Object.keys(quote).toSorted(), [
				"occasion",
				"season",
				"text",
				"week",
			]);
		}
	});
});

describe("gm, the content", () => {
	test("an unknown, malformed or non GM eid returns the error message", async () => {
		const owner = makeOwner(9999, 0);
		await idb.cache.executives.put(owner);
		for (const eid of [123_456, Number.NaN, owner.eid]) {
			assert.deepStrictEqual(await load(eid), {
				errorMessage: "General manager not found",
			});
		}
		await idb.cache.executives.delete(owner.eid);
	});

	test("an unemployed GM returns no team and keeps his history", async () => {
		const gm = planted[2]!;
		const open = gm.tenures[0]!;
		const ended = { ...gm, tenures: [{ ...open, end: { ...open.start } }] };
		await idb.cache.executives.put(ended);
		const payload = (await load(gm.eid))!;
		const strategy = await getGmStrategy(gm.eid);
		await idb.cache.executives.put(gm);

		assert.isUndefined(payload.team);
		assert.strictEqual(payload.overview.quotes.length, 2);
		assert.strictEqual(payload.relationship.rows.length, 4);
		assert.deepStrictEqual(strategy!.metrics, []);
	});

	test("the team and the record are filled for a current GM", async () => {
		const gm = planted[0]!;
		const payload = (await load(gm.eid))!;
		assert.strictEqual(payload.team.tid, gm.tenures[0]!.tid);
		assert.strictEqual(payload.gm.eid, gm.eid);
		assert.strictEqual(payload.overview.yearsInJob, 1);
		assert.strictEqual(payload.overview.job.seasons, 0);
	});

	test("metrics carry base, percentile and median, and a new GM has null values, not NaN", async () => {
		const strategy = (await getGmStrategy(plain.eid))!;
		assert.isAbove(strategy.metrics.length, 0);
		for (const metric of strategy.metrics) {
			assert.property(metric, "base");
			assert.property(metric, "percentile");
			assert.property(metric, "median");
			assert.isFalse(Number.isNaN(metric.value));
			assert.isFalse(Number.isNaN(metric.percentile));
			assert.isFalse(Number.isNaN(metric.median));
		}
		const age = strategy.metrics.find((m) => m.key === "avgAgeAcquired")!;
		assert.isNull(age.value);
		assert.isNull(age.percentile);
		const capRoom = strategy.metrics.find((m) => m.key === "capRoom")!;
		assert.isNumber(capRoom.median);
		assert.isAbove(strategy.rosterCount, 0);
		assert.strictEqual(strategy.arrivedCount, 0);
	});

	test("the strategy lists every evidence key, and none is a hidden field name", async () => {
		const strategy = (await getGmStrategy(plain.eid))!;
		assert.deepStrictEqual(
			strategy.metrics.map((m) => m.key),
			[...EVIDENCE_KEYS],
		);
		const hidden = new Set(HIDDEN_KEYS.map((key) => key.toLowerCase()));
		for (const key of EVIDENCE_KEYS) {
			assert.isFalse(hidden.has(key.toLowerCase()), key);
		}
		for (const key of EVIDENCE_KEYS.slice(-6)) {
			const metric = strategy.metrics.find((m) => m.key === key)!;
			assert.isNull(metric.value, key);
			assert.strictEqual(metric.base, 0, key);
		}
	});

	test("the payload no longer carries the strategy, which loads on its own", async () => {
		const payload = (await load(plain.eid))!;
		assert.notProperty(payload, "strategy");
		assert.isUndefined(await getGmStrategy(123_456));
		assert.isUndefined(await getGmStrategy(Number.NaN));
	});

	test("a relationship row names its players and picks", async () => {
		const gm = planted[0]!;
		const trade = gm.memories.find((m) => m.kind === "trade")!;
		const named = (await idb.cache.players.get(trade.pids[0]!))!;
		const pick = (await idb.cache.draftPicks.get(trade.dpids[0]!))!;
		const { relationship } = (await load(gm.eid))!;
		const row = relationship.rows.find(
			(r: { kind: string }) => r.kind === "trade",
		);
		assert.deepStrictEqual(row.players, [
			{ pid: named.pid, name: `${named.firstName} ${named.lastName}` },
		]);
		assert.deepStrictEqual(row.picks, [
			{ season: pick.season, round: pick.round },
		]);
	});

	test("a pick that is gone and a deleted player are named from the trade that moved them", async () => {
		const gm = planted[0]!;
		const gone = { pid: 987_654, name: "Gone Player" };
		const eid = (await idb.cache.events.add({
			type: "trade",
			pids: [gone.pid],
			dpids: [],
			tids: [0, gm.tenures[0]!.tid],
			season: g.get("season"),
			phase: g.get("phase"),
			teams: [
				{
					assets: [{ dpid: GONE_DPID, season: 2030, round: 2, originalTid: 1 }],
				},
				{
					assets: [
						{
							...gone,
							contract: { amount: 1, exp: 2030 },
							ratingsIndex: 0,
							statsIndex: 0,
						},
					],
				},
			],
		} as unknown as EventBBGM)) as unknown as number;
		const memory = {
			...gm.memories[0]!,
			pids: [gone.pid],
			dpids: [GONE_DPID],
			eventEid: eid,
		};
		await idb.cache.executives.put({ ...gm, memories: [memory] });
		try {
			const { relationship } = (await load(gm.eid))!;
			assert.deepStrictEqual(relationship.rows[0].players, [gone]);
			assert.deepStrictEqual(relationship.rows[0].picks, [
				{ season: 2030, round: 2 },
			]);
		} finally {
			await idb.cache.executives.put(gm);
			await idb.cache.events.delete(eid);
			resetExecutiveState();
		}
	});

	test("the transactions list shows a trade in the tenure", async () => {
		const { transactions } = (await load(planted[0]!.eid))!;
		assert.strictEqual(transactions.length, 1);
		assert.strictEqual(transactions[0].kind, "trade");
		assert.strictEqual(transactions[0].received.length, 1);
		assert.strictEqual(transactions[0].sent[0].kind, "pick");
	});
});

describe("gm, loading", () => {
	test("league evidence for 31 GMs reads each season's events once, then not at all", async () => {
		resetExecutiveState();
		const spy = vi.spyOn(idb.merged.events, "getAll");
		const seasons = g.get("season") - g.get("startingSeason") + 1;
		await load(plain.eid);
		await getGmStrategy(plain.eid);
		const cold = spy.mock.calls.length;
		assert.isAtMost(cold, seasons);
		assert.isBelow(cold, NUM_AI_GMS);

		spy.mockClear();
		await load(planted[0]!.eid);
		await getGmStrategy(planted[0]!.eid);
		assert.strictEqual(spy.mock.calls.length, 0);
	});

	test("it reloads on a new eid or a relevant update and skips an irrelevant one", async () => {
		const gm = planted[0]!;
		assert.isDefined(await load(gm.eid, ["gameSim"], { eid: gm.eid }));
		assert.isDefined(await load(gm.eid, ["clearInbox"], { eid: plain.eid }));
		assert.isUndefined(await load(gm.eid, ["clearInbox"], { eid: gm.eid }));
	});

	test("a game attribute update clears the evidence memo", async () => {
		const gm = planted[0]!;
		const capRoom = async () =>
			(await getGmStrategy(gm.eid))!.metrics.find((m) => m.key === "capRoom")!
				.value;
		const before = await capRoom();
		const cap = g.get("salaryCap");
		const extra = 1_000;
		g.setWithoutSavingToDB("salaryCap", cap + extra);
		try {
			assert.strictEqual(await capRoom(), before);
			await load(gm.eid, ["gameAttributes"]);
			assert.strictEqual(await capRoom(), before! + extra);
		} finally {
			g.setWithoutSavingToDB("salaryCap", cap);
		}
	});
});
