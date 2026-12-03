import { isGm } from "../kernel/roles.ts";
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
import type { TeamSeason } from "../../../../common/types/team.ts";
import { defaultGameAttributes } from "../../../../common/defaultGameAttributes.ts";
import { cleanup } from "../../../../test/smoke-helpers.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import newPhaseBeforeDraft from "../../phase/newPhaseBeforeDraft.ts";
import { executiveHooks } from "./index.ts";
import { onSeasonEnd } from "./onSeasonEnd.ts";
import * as speakModule from "./speak.ts";
import { gmOf } from "../testing/tradeFixtures.ts";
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

const touched: TeamSeason[] = [];
const created: number[] = [];

afterEach(async () => {
	await idb.cache.teamSeasons.putAll(touched);
	for (const rid of created) {
		await idb.cache.teamSeasons.delete(rid);
	}
	touched.length = 0;
	created.length = 0;
});

const setRecord = async (
	tid: number,
	season: number,
	row: { won: number; lost: number; tied?: number },
) => {
	const existing = await idb.cache.teamSeasons.indexGet(
		"teamSeasonsBySeasonTid",
		[season, tid],
	);
	if (existing !== undefined) {
		touched.push(existing);
		await idb.cache.teamSeasons.put({
			...existing,
			...row,
			tied: row.tied ?? 0,
		});
		return;
	}
	const all = await idb.cache.teamSeasons.getAll();
	const { rid: _rid, ...rest } = all[0]!;
	const rid = Math.max(...all.map((ts) => ts.rid)) + 1;
	await idb.cache.teamSeasons.put({
		...rest,
		rid,
		tid,
		season,
		...row,
		tied: row.tied ?? 0,
	});
	created.push(rid);
};

describe("onSeasonEnd", () => {
	test("every AI GM can speak once at season end", async () => {
		const spy = vi.spyOn(speakModule, "speak");
		await onSeasonEnd();
		assert.strictEqual(spy.mock.calls.length, 31);
		const gms = (await idb.cache.executives.getAll()).filter(isGm);
		const quotes = gms.flatMap((gm) => gm.quotes);
		assert.isAtLeast(quotes.length, 15);
		assert.isAtMost(quotes.length, 31);
		for (const quote of quotes) {
			assert.strictEqual(quote.occasion, "seasonEnd");
			assert.strictEqual(quote.week, 21);
		}
	});

	test("the record fact is the final record and recordLastSeason is the previous season", async () => {
		const spy = vi.spyOn(speakModule, "speak");
		const season = g.get("season");
		await setRecord(AI, season, { won: 11, lost: 5, tied: 1 });
		await setRecord(AI, season - 1, { won: 6, lost: 11 });
		await onSeasonEnd();
		const call = spy.mock.calls.find(([i]) => i.eid === gmEid)![0];
		assert.strictEqual(call.facts.record, "11-5-1");
		assert.strictEqual(call.facts.recordLastSeason, "6-11");
		assert.deepEqual(call.salt, [season]);
		assert.strictEqual(call.occasion, "seasonEnd");
	});

	test("the previous season is left out when it does not exist", async () => {
		const spy = vi.spyOn(speakModule, "speak");
		await onSeasonEnd();
		const call = spy.mock.calls.find(([i]) => i.eid === gmEid)![0];
		assert.isUndefined(call.facts.recordLastSeason);
		assert.isDefined(call.facts.record);
	});

	test("user team is skipped", async () => {
		const spy = vi.spyOn(speakModule, "speak");
		await onSeasonEnd();
		const eids = spy.mock.calls.map(([i]) => i.eid);
		assert.strictEqual(new Set(eids).size, eids.length);
		assert.isUndefined(await gmOfOrUndefined(USER));
	});

	test("a team without a team season is skipped", async () => {
		const spy = vi.spyOn(speakModule, "speak");
		const real = idb.cache.teamSeasons.indexGet.bind(idb.cache.teamSeasons);
		vi.spyOn(idb.cache.teamSeasons, "indexGet").mockImplementation(
			(index, key) =>
				Array.isArray(key) && key[1] === AI
					? Promise.resolve(undefined)
					: real(index, key),
		);
		await onSeasonEnd();
		assert.strictEqual(spy.mock.calls.length, 30);
	});

	test("it never touches Math.random", async () => {
		const spy = vi.spyOn(Math, "random");
		await onSeasonEnd();
		assert.strictEqual(spy.mock.calls.length, 0);
	});
});

describe("newPhaseBeforeDraft", () => {
	test("the season end hook failing does not break the phase change", async () => {
		vi.spyOn(console, "error").mockImplementation(() => {});
		vi.spyOn(executiveHooks, "onSeasonEnd").mockRejectedValue(
			new Error("down"),
		);
		const result = await newPhaseBeforeDraft({});
		assert.isDefined(result);
	});
});

let gmEid = 0;
beforeEach(async () => {
	gmEid = (await gmOf(AI)).eid;
});

const gmOfOrUndefined = async (tid: number) => {
	const all = (await idb.cache.executives.getAll()).filter(isGm);
	return all.find((gm) =>
		gm.tenures.some((t) => t.tid === tid && t.end === undefined),
	);
};
