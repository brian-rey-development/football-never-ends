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
import { toUI } from "../../../util/toUI.ts";
import * as toUIModule from "../../../util/toUI.ts";
import * as corpusModule from "../text/quotes/corpus.ts";
import { emptyQuoteUsage } from "../text/quotes/generate.ts";
import { freshExecutives, openTestLeague } from "../testing/testLeague.ts";
import { loadQuoteUsage, saveQuoteUsage } from "./quoteUsage.ts";
import { LEAGUE_SETUP_TIMEOUT_MS } from "../../../../test/timeouts.ts";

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

describe("quote usage", () => {
	test("loadQuoteUsage survives a malformed attribute", async () => {
		const spy = vi.spyOn(console, "error").mockImplementation(() => {});
		g.setWithoutSavingToDB("executiveQuoteUsage", { version: 9 } as never);
		const usage = await loadQuoteUsage();
		assert.strictEqual(usage.quotes, 0);
		assert.strictEqual(spy.mock.calls.length, 1);
	});

	test("loadQuoteUsage fails when the corpus does not load instead of starting empty", async () => {
		const spy = vi.spyOn(console, "error").mockImplementation(() => {});
		vi.spyOn(corpusModule, "loadQuoteCorpus").mockRejectedValue(
			new Error("no corpus"),
		);
		let thrown: unknown;
		await loadQuoteUsage().catch((error: unknown) => {
			thrown = error;
		});
		assert.instanceOf(thrown, Error);
		assert.strictEqual(spy.mock.calls.length, 0);
	});

	test("saveQuoteUsage round-trips through the attribute", async () => {
		const usage = emptyQuoteUsage();
		usage.quotes = 3;
		usage.league.set("trade.x", 203005);
		usage.gm.set(4, new Map([["trade.x", 203005]]));
		await saveQuoteUsage(usage, 203006);
		const loaded = await loadQuoteUsage();
		assert.strictEqual(loaded.quotes, 3);
		assert.strictEqual(loaded.league.get("trade.x"), 203005);
		assert.strictEqual(loaded.gm.get(4)!.get("trade.x"), 203005);
		const stored = (await idb.cache.gameAttributes.get("executiveQuoteUsage"))!;
		assert.strictEqual((stored.value as { quotes: number }).quotes, 3);
	});

	test("saving does not call toUI", async () => {
		const spy = vi.spyOn(toUIModule, "toUI");
		await toUI("setGameAttributes", [{}, undefined]);
		assert.strictEqual(spy.mock.calls.length, 1, "the spy sees util calls");
		spy.mockClear();
		const usage = emptyQuoteUsage();
		usage.quotes = 1;
		await saveQuoteUsage(usage, 203006);
		assert.strictEqual(spy.mock.calls.length, 0);
	});
});
