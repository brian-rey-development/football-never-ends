import { afterEach, assert, beforeEach, describe, test, vi } from "vitest";
import { PHASE } from "../../../../../common/constants.ts";
import type {
	Executive,
	ExecutiveTenure,
} from "../../../../../common/executiveTypes.ts";
import { mockIDBLeague, resetG } from "../../../../../test/helpers.ts";
import { idb } from "../../../../db/idb.ts";
import g from "../../../../util/g.ts";
import { getPayrollSeason } from "../../../../util/getPayrollSeason.ts";
import { buildEvidenceInput } from "./build.ts";
import { loadEvidenceInput } from "./load.ts";
import { loadEvidenceInputs } from "./loadMany.ts";
import {
	KIT_SEASON,
	kitOtherTid,
	kitSigningEvent,
	kitTradeEvent,
	makeKitGm,
	makeKitPlayer,
	markAt,
	setupKit,
} from "../../testing/evidenceKit.ts";

const FIRST_SEASON = KIT_SEASON - 3;
const TID_A = 1;
const TID_B = 2;
const SALARY_CAP = 200_000;
const START = markAt(FIRST_SEASON, PHASE.PRESEASON);

const gmFor = (eid: number, tid: number, extra: ExecutiveTenure[] = []) =>
	makeKitGm(eid, [{ tid, start: START }, ...extra]);

// The pre batch implementation, kept as the reference the batch must match
const referenceInput = async (executive: Executive, tid: number) => {
	const tenures = executive.tenures.filter((tenure) => tenure.tid === tid);
	const season = g.get("season");
	const first = Math.min(season, ...tenures.map((t) => t.start.season));
	const events = [];
	for (let s = first; s <= season; s++) {
		events.push(...(await idb.merged.events.getAll({ season: s })));
	}
	const roster = await idb.cache.players.indexGetAll("playersByTid", tid);
	const pids = events.flatMap((e) => e.pids ?? []);
	const found = await idb.merged.players.getAll({ pids });
	return buildEvidenceInput({
		tenures,
		tid,
		season,
		phase: g.get("phase"),
		payrollSeason: getPayrollSeason(),
		salaryCap: g.get("salaryCap"),
		events,
		players: new Map([...found, ...roster].map((p) => [p.pid, p] as const)),
		roster,
	});
};

const fixture = async () => {
	const a1 = makeKitPlayer({ pid: 1, tid: TID_A, age: 24 });
	const a2 = makeKitPlayer({ pid: 2, tid: TID_A, age: 31 });
	const b1 = makeKitPlayer({ pid: 3, tid: TID_B, age: 27 });
	const out = makeKitPlayer({ pid: 4, tid: kitOtherTid, age: 29 });
	await setupKit(
		[a1, a2, b1, out],
		[
			kitTradeEvent([kitOtherTid, TID_A], [a1], [out], FIRST_SEASON + 1),
			kitTradeEvent([TID_B, TID_A], [a2], [b1], KIT_SEASON),
			kitTradeEvent([kitOtherTid, TID_B], [b1], [], KIT_SEASON - 1),
			kitSigningEvent(TID_B, b1, KIT_SEASON, PHASE.FREE_AGENCY),
		],
	);
};

beforeEach(() => {
	resetG();
	g.setWithoutSavingToDB("season", KIT_SEASON);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	g.setWithoutSavingToDB("salaryCap", SALARY_CAP);
	idb.league = mockIDBLeague();
});

afterEach(() => {
	vi.restoreAllMocks();
	idb.league = undefined as never;
});

describe("loadEvidenceInputs", () => {
	test("reads each season once no matter how many GMs", async () => {
		await fixture();
		const spy = vi.spyOn(idb.merged.events, "getAll");
		const gms = [gmFor(1, TID_A), gmFor(2, TID_B), gmFor(3, kitOtherTid)];
		await loadEvidenceInputs(
			gms.map((executive) => ({
				executive,
				tid: executive.tenures[0]!.tid,
			})),
		);
		assert.strictEqual(spy.mock.calls.length, KIT_SEASON - FIRST_SEASON + 1);
	});

	test("reads players once", async () => {
		await fixture();
		const spy = vi.spyOn(idb.merged.players, "getAll");
		await loadEvidenceInputs([
			{ executive: gmFor(1, TID_A), tid: TID_A },
			{ executive: gmFor(2, TID_B), tid: TID_B },
		]);
		assert.strictEqual(spy.mock.calls.length, 1);
	});

	test("matches the per GM reference for every GM", async () => {
		await fixture();
		const requests = [TID_A, TID_B, kitOtherTid].map((tid, i) => ({
			executive: gmFor(i + 1, tid),
			tid,
		}));
		const batch = await loadEvidenceInputs(requests);
		for (const { executive, tid } of requests) {
			assert.deepStrictEqual(
				batch.get(executive.eid),
				await referenceInput(executive, tid),
			);
		}
	});

	test("loadEvidenceInput is the batch of one", async () => {
		await fixture();
		const executive = gmFor(1, TID_A);
		assert.deepStrictEqual(
			await loadEvidenceInput(executive, TID_A),
			await referenceInput(executive, TID_A),
		);
	});

	test("a GM with two tenures on one team keeps both", async () => {
		await fixture();
		const handover = markAt(FIRST_SEASON + 2, PHASE.PRESEASON);
		const returning = makeKitGm(1, [
			{ tid: TID_A, start: START, end: handover },
			{ tid: TID_A, start: markAt(KIT_SEASON, PHASE.PRESEASON) },
		]);
		const input = (
			await loadEvidenceInputs([{ executive: returning, tid: TID_A }])
		).get(1)!;
		assert.strictEqual(input.trades.length, 2);
		assert.deepStrictEqual(input, await referenceInput(returning, TID_A));
	});

	test("a GM with no events gets an empty input, not an error", async () => {
		await setupKit([], []);
		const input = (
			await loadEvidenceInputs([{ executive: gmFor(1, TID_A), tid: TID_A }])
		).get(1)!;
		assert.deepStrictEqual(input.trades, []);
		assert.deepStrictEqual(input.signings, []);
		assert.deepStrictEqual(input.roster, []);
	});

	test("no requests read nothing", async () => {
		await setupKit([], []);
		const spy = vi.spyOn(idb.merged.events, "getAll");
		assert.strictEqual((await loadEvidenceInputs([])).size, 0);
		assert.strictEqual(spy.mock.calls.length, 0);
	});
});
