import { afterEach, assert, beforeEach, describe, test, vi } from "vitest";
import { PHASE } from "../../../../../common/constants.ts";
import { mockIDBLeague, resetG } from "../../../../../test/helpers.ts";
import { idb } from "../../../../db/idb.ts";
import g from "../../../../util/g.ts";
import {
	clearLeagueEvidenceMemo,
	evidenceKey,
	loadLeagueEvidence,
} from "./league.ts";
import {
	KIT_SEASON,
	kitOtherTid,
	kitTradeEvent,
	makeKitGm,
	makeKitPlayer,
	markAt,
	setupKit,
} from "../../testing/evidenceKit.ts";

const FIRST_SEASON = KIT_SEASON - 3;
// Three seasons played and the regular season, the second of the nine phases, begun
const TENURE_SEASONS = 3 + 1 / 9;
const SALARY_CAP = 200_000;
const START = markAt(FIRST_SEASON, PHASE.PRESEASON);
const TIDS = [1, 2, 3];
const TRADES_BY_TID = new Map([
	[1, 0],
	[2, 2],
	[3, 1],
]);

const hire = async (eid: number, tid: number) => {
	const gm = makeKitGm(eid, [{ tid, start: START }]);
	await idb.cache.executives.add(gm);
	return gm;
};

const fixture = async () => {
	const traded = TIDS.flatMap((tid) =>
		Array.from({ length: TRADES_BY_TID.get(tid)! }, (_, i) =>
			makeKitPlayer({ pid: tid * 10 + i, tid, age: 30 }),
		),
	);
	const events = traded.map((p) =>
		kitTradeEvent([kitOtherTid, p.tid], [p], [], KIT_SEASON),
	);
	const inherited = makeKitPlayer({ pid: 99, tid: 1, age: 22 });
	await setupKit([...traded, inherited], events);
	return Promise.all(TIDS.map((tid, i) => hire(i + 1, tid)));
};

const metricOf = async (eid: number, key: string) =>
	(await loadLeagueEvidence()).get(eid)!.metrics.find((m) => m.key === key)!;

beforeEach(() => {
	resetG();
	g.setWithoutSavingToDB("lid", 1);
	g.setWithoutSavingToDB("season", KIT_SEASON);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	g.setWithoutSavingToDB("salaryCap", SALARY_CAP);
	idb.league = mockIDBLeague();
	clearLeagueEvidenceMemo();
});

afterEach(() => {
	vi.restoreAllMocks();
	idb.league = undefined as never;
});

describe("loadLeagueEvidence", () => {
	test("percentiles are computed across all current GMs", async () => {
		await fixture();
		const rate = (eid: number) => metricOf(eid, "tradesPerSeason");
		assert.strictEqual((await rate(1)).value, 0);
		assert.approximately((await rate(2)).value!, 2 / TENURE_SEASONS, 1e-9);
		assert.approximately((await rate(1)).percentile!, 100 / 6, 1e-9);
		assert.approximately((await rate(3)).percentile!, 50, 1e-9);
		assert.approximately((await rate(2)).percentile!, 500 / 6, 1e-9);
	});

	test("a GM with no decisions has null values and null percentiles and no NaN", async () => {
		await fixture();
		const age = await metricOf(1, "avgAgeAcquired");
		assert.isNull(age.value);
		assert.isNull(age.percentile);
		for (const evidence of (await loadLeagueEvidence()).values()) {
			for (const m of evidence.metrics) {
				assert.isFalse(Number.isNaN(m.value));
				assert.isFalse(Number.isNaN(m.percentile));
			}
		}
	});

	test("only current GMs are keyed", async () => {
		await fixture();
		const closed = makeKitGm(7, [
			{ tid: 1, start: START, end: markAt(FIRST_SEASON + 1, PHASE.DRAFT) },
		]);
		await idb.cache.executives.add(closed);
		assert.deepStrictEqual(
			[...(await loadLeagueEvidence()).keys()].toSorted((a, b) => a - b),
			[1, 2, 3],
		);
	});

	test("arrivedCount excludes inherited players", async () => {
		await fixture();
		const { arrivedCount, rosterCount } = (await loadLeagueEvidence()).get(1)!;
		assert.strictEqual(rosterCount, 1);
		assert.strictEqual(arrivedCount, 0);
	});

	test("a second call with the same key does not read events", async () => {
		await fixture();
		const first = await loadLeagueEvidence();
		const spy = vi.spyOn(idb.merged.events, "getAll");
		assert.strictEqual(await loadLeagueEvidence(), first);
		assert.strictEqual(spy.mock.calls.length, 0);
	});

	test("a new event eid, a new phase or a new hire refreshes", async () => {
		const gms = await fixture();
		const first = await loadLeagueEvidence();

		await idb.cache.events.add({
			...kitTradeEvent([kitOtherTid, 1], [], []),
			eid: 5000,
		} as never);
		const afterEvent = await loadLeagueEvidence();
		assert.notStrictEqual(afterEvent, first);

		g.setWithoutSavingToDB("phase", PHASE.PLAYOFFS);
		const afterPhase = await loadLeagueEvidence();
		assert.notStrictEqual(afterPhase, afterEvent);

		await hire(gms.length + 1, 4);
		assert.notStrictEqual(await loadLeagueEvidence(), afterPhase);
	});
});

describe("evidenceKey", () => {
	const parts = {
		lid: 1,
		season: 2016,
		phase: PHASE.REGULAR_SEASON,
		nextEventEid: 10,
		gmSignature: "a",
	};

	test("every part changes the key", () => {
		const base = evidenceKey(parts);
		for (const change of [
			{ lid: 2 },
			{ season: 2017 },
			{ phase: PHASE.PLAYOFFS },
			{ nextEventEid: 11 },
			{ gmSignature: "b" },
		]) {
			assert.notStrictEqual(evidenceKey({ ...parts, ...change }), base);
		}
	});
});
