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
import type { Executive } from "../../../../common/executiveTypes.ts";
import { cleanup } from "../../../../test/smoke-helpers.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import { freshExecutives, openTestLeague } from "../testing/testLeague.ts";
import { currentGms, gmForTid, markNow, updateExecutive } from "./store.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";

let gms: Executive[];

beforeAll(openTestLeague, LEAGUE_SETUP_TIMEOUT_MS);
afterAll(cleanup);

beforeEach(async () => {
	gms = await freshExecutives();
});

afterEach(() => {
	vi.restoreAllMocks();
});

const withQuote = (gm: Executive): Executive => ({
	...gm,
	quotes: [
		...gm.quotes,
		{ season: 2016, week: 0, occasion: "signing", text: "hi", frameIds: [] },
	],
});

describe("updateExecutive", () => {
	test("writes the changed row and skips the write when change returns undefined", async () => {
		const gm = gms[0]!;
		const written = await updateExecutive(gm.eid, withQuote);
		assert.strictEqual(written!.quotes.length, 1);
		assert.strictEqual(
			(await idb.cache.executives.get(gm.eid))!.quotes.length,
			1,
		);

		const put = vi.spyOn(idb.cache.executives, "put");
		assert.isUndefined(await updateExecutive(gm.eid, () => undefined));
		assert.isUndefined(await updateExecutive(99999, withQuote));
		assert.strictEqual(put.mock.calls.length, 0);
	});

	test("concurrent updates to one executive are all kept", async () => {
		const gm = gms[0]!;
		const close = (row: Executive): Executive => ({
			...row,
			tenures: row.tenures.map((t) => ({
				...t,
				end: { season: 2016, phase: 1 as const },
			})),
		});
		await Promise.all([
			updateExecutive(gm.eid, withQuote),
			updateExecutive(gm.eid, close),
			updateExecutive(gm.eid, withQuote),
		]);
		const final = (await idb.cache.executives.get(gm.eid))!;
		assert.strictEqual(final.quotes.length, 2);
		assert.isDefined(final.tenures[0]!.end);
	});
});

describe("current GMs", () => {
	test("currentGms lists gms with an open tenure", async () => {
		const gm = gms[0]!;
		await updateExecutive(gm.eid, (row) => ({
			...row,
			tenures: row.tenures.map((t) => ({
				...t,
				end: { season: 2016, phase: 1 as const },
			})),
		}));
		const current = await currentGms();
		assert.strictEqual(current.length, gms.length - 1);
		assert.isFalse(current.some((row) => row.eid === gm.eid));
	});

	test("gmForTid finds the gm in charge at a mark", async () => {
		const gm = gms[0]!;
		const tid = gm.tenures[0]!.tid;
		const at = await markNow();
		assert.strictEqual(gmForTid(await currentGms(), tid, at)?.eid, gm.eid);
		assert.isUndefined(gmForTid(await currentGms(), 0, at));
	});

	test("markNow can place the mark at an event eid", async () => {
		const mark = await markNow(5);
		assert.strictEqual(mark.eventEid, 5);
		assert.strictEqual(mark.season, g.get("season"));
	});
});
