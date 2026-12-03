import { assert, describe, test } from "vitest";
import type { Executive } from "../../../../common/executiveTypes.ts";
import {
	assertNoHiddenFields,
	sentinelsFor,
} from "../testing/assertNoHiddenFields.ts";
import {
	hiddenBlock,
	toMemoryRows,
	toPublicGm,
	toPublicQuotes,
} from "./publicProfile.ts";
import { sentinelGm } from "../testing/sentinelGm.ts";

const gm = sentinelGm(3, 5);
const sentinels = sentinelsFor([gm]);

const keys = (value: object) => Object.keys(value).toSorted();

describe("toPublicGm", () => {
	test("has exactly the public identity fields", () => {
		const row = toPublicGm(gm);
		assert.deepStrictEqual(keys(row), [
			"background",
			"born",
			"eid",
			"firstName",
			"gender",
			"lastName",
			"tenureStartSeason",
		]);
		assert.strictEqual(row.born, gm.born.year);
		assert.strictEqual(row.tenureStartSeason, 2020);
	});

	test("a GM with no open tenure has no tenure start", () => {
		const former: Executive = {
			...gm,
			tenures: [{ ...gm.tenures[0]!, end: { season: 2021, phase: 1 } }],
		};
		assert.isUndefined(toPublicGm(former).tenureStartSeason);
	});

	test("passes the privacy walker", () => {
		assertNoHiddenFields(toPublicGm(gm), sentinels);
	});
});

describe("toPublicQuotes", () => {
	test("exposes text, season, week and occasion only, newest first", () => {
		const quotes = toPublicQuotes(gm, 10);
		assert.deepStrictEqual(
			quotes.map((q) => q.text),
			["Newer quote 3.", "Older quote 3."],
		);
		assert.deepStrictEqual(keys(quotes[0]!), [
			"occasion",
			"season",
			"text",
			"week",
		]);
		assertNoHiddenFields(quotes, sentinels);
	});

	test("the limit keeps the newest", () => {
		assert.deepStrictEqual(
			toPublicQuotes(gm, 1).map((q) => q.text),
			["Newer quote 3."],
		);
	});

	test("a later stored quote wins a tie on week", () => {
		const tied = {
			...gm,
			quotes: gm.quotes.map((q) => ({ ...q, week: 1 })),
		};
		assert.strictEqual(toPublicQuotes(tied, 1)[0]!.text, "Newer quote 3.");
	});
});

describe("toMemoryRows", () => {
	test("has no valence, intensity or follow up, newest first", () => {
		const rows = toMemoryRows(gm);
		assert.deepStrictEqual(
			rows.map((r) => r.kind),
			["outperformedAfterTrade", "injuredAfterTrade", "rejectedOffer", "trade"],
		);
		for (const row of rows) {
			assert.notProperty(row, "valence");
			assert.notProperty(row, "intensity");
			assert.notProperty(row, "follow");
			assert.notProperty(row, "quoted");
			assert.notProperty(row, "eventEid");
		}
		assertNoHiddenFields(rows, sentinels);
	});

	test("only an injury carries a phrase, under a key the walker allows", () => {
		const rows = toMemoryRows(gm);
		const injury = rows.find((r) => r.kind === "injuredAfterTrade")!;
		assert.strictEqual(injury.injury, "the torn ACL");
		assert.deepStrictEqual(keys(rows.find((r) => r.kind === "trade")!), [
			"dpids",
			"kind",
			"picks",
			"pids",
			"players",
			"season",
			"week",
		]);
	});

	test("a rejected offer keeps its kind and week and no assets", () => {
		const row = toMemoryRows(gm).find((r) => r.kind === "rejectedOffer")!;
		assert.deepStrictEqual(row, {
			kind: "rejectedOffer",
			season: 2020,
			week: 3,
			pids: [],
			dpids: [],
			players: [],
			picks: [],
		});
	});

	test("a row names its players and picks from the labels, and skips what has none", () => {
		const labels = {
			players: new Map([[11, "Sam Okafor"]]),
			picks: new Map([[3, { season: 2022, round: 1 }]]),
		};
		const rows = toMemoryRows(gm, labels);
		const trade = rows.find((r) => r.kind === "trade")!;
		assert.deepStrictEqual(trade.players, [{ pid: 11, name: "Sam Okafor" }]);
		assert.deepStrictEqual(trade.picks, [{ season: 2022, round: 1 }]);
		const outperformed = rows.find((r) => r.kind === "outperformedAfterTrade")!;
		assert.deepStrictEqual(outperformed.pids, [12]);
		assert.deepStrictEqual(outperformed.players, []);
		assertNoHiddenFields(rows, sentinels);
	});

	test("rows do not share arrays with the stored memory", () => {
		const row = toMemoryRows(gm).find((r) => r.kind === "trade")!;
		row.pids.push(999);
		assert.deepStrictEqual(gm.memories[0]!.pids, [11]);
	});
});

describe("hiddenBlock", () => {
	test("carries archetype, traits, voice and memories, and the walker sees them", () => {
		const block = hiddenBlock(gm);
		assert.strictEqual(block.archetype, gm.archetype);
		assert.deepStrictEqual(block.traits, gm.traits);
		assert.deepStrictEqual(block.voice, gm.voice);
		assert.deepStrictEqual(block.memories, gm.memories);
		assert.throws(() => assertNoHiddenFields(block, sentinels));
	});

	test("is a copy, so changing it leaves the stored GM alone", () => {
		const block = hiddenBlock(gm);
		block.traits.positional.QB = 0;
		block.voice.tics.push("x");
		assert.notStrictEqual(gm.traits.positional.QB, 0);
		assert.strictEqual(gm.voice.tics.length, 2);
	});
});
