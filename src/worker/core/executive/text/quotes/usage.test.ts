import { makeSeededRandom } from "@fne/kernel";
import { assert, beforeAll, describe, test } from "vitest";
import { NEUTRAL_TRAITS } from "../../kernel/traits.ts";
import { drawVoice } from "../voice.ts";
import {
	emptyQuoteUsage,
	generateQuote,
	GM_FRAME_COOLDOWN_WEEKS,
	onCooldown,
	USAGE_HORIZON_WEEKS,
	type QuoteUsage,
} from "./generate.ts";
import { deserializeQuoteUsage, serializeQuoteUsage } from "./usage.ts";
import { loadQuoteCorpus } from "./corpus.ts";

beforeAll(loadQuoteCorpus);

const SEASON_START = 202_600;
const LATE_WEEK = 202_540;
const WEEKS = 30;
const GMS = [1, 2, 3];
const MAX_BYTES_PER_QUOTE = 250;

const VOICE = drawVoice("capologist", makeSeededRandom(1), new Map());

const quoteAt = (
	usage: QuoteUsage,
	rng: () => number,
	eid: number,
	weekIndex: number,
) =>
	generateQuote({
		eid,
		archetype: "opportunist",
		traits: NEUTRAL_TRAITS,
		voice: VOICE,
		gender: "male",
		occasion: "signing",
		facts: {
			playerName: "Dayo Okafor",
			playerLastName: "Okafor",
			playerAge: "27",
			position: "WR",
			record: "6-3",
			teamRegion: "Tampa",
			contractYears: "three",
		},
		weekIndex,
		rng,
		usage,
	});

const run = (
	usage: QuoteUsage,
	rng: () => number,
	from: number,
	weeks: number,
) =>
	Array.from({ length: weeks }, (_, week) =>
		GMS.map((eid) => quoteAt(usage, rng, eid, from + week)?.frameIds.join(" ")),
	).flat();

const fill = (usage: QuoteUsage) => {
	run(usage, makeSeededRandom(7), SEASON_START, WEEKS);
	return usage;
};

const roundTrip = (usage: QuoteUsage, now: number) => {
	const text = JSON.stringify(serializeQuoteUsage(usage, now));
	return deserializeQuoteUsage(JSON.parse(text) as unknown);
};

describe("weekIndex cooldowns", () => {
	test("52 units block 51 weeks and clear on the 52nd", () => {
		const last = SEASON_START;
		assert.isTrue(onCooldown(last, last + 51, GM_FRAME_COOLDOWN_WEEKS));
		assert.isFalse(onCooldown(last, last + 52, GM_FRAME_COOLDOWN_WEEKS));
	});

	test("a frame said late in a season is free the next season", () => {
		assert.isTrue(
			onCooldown(LATE_WEEK, LATE_WEEK + 10, GM_FRAME_COOLDOWN_WEEKS),
		);
		assert.isFalse(
			onCooldown(LATE_WEEK, SEASON_START, GM_FRAME_COOLDOWN_WEEKS),
		);
	});
});

describe("quote usage serialization", () => {
	test("round-trips through JSON", () => {
		const usage = fill(emptyQuoteUsage());
		assert.isAbove(usage.quotes, 0);
		assert.deepEqual(roundTrip(usage, SEASON_START + WEEKS), usage);
	});

	test("a season of a full league stays small", () => {
		const usage = fill(emptyQuoteUsage());
		const bytes = JSON.stringify(
			serializeQuoteUsage(usage, SEASON_START + WEEKS),
		).length;
		console.log(`${usage.quotes} quotes serialize to ${bytes} bytes`);
		assert.isAtMost(bytes / usage.quotes, MAX_BYTES_PER_QUOTE);
	});

	test("drops week entries past the longest cooldown but keeps the rotation order", () => {
		const usage = fill(emptyQuoteUsage());
		const later = SEASON_START + WEEKS + USAGE_HORIZON_WEEKS;
		const stored = serializeQuoteUsage(usage, later);
		assert.strictEqual(stored.version, 1);
		assert.deepEqual(stored.league, {});
		assert.deepEqual(stored.gm, {});
		assert.deepEqual(
			Object.keys(stored.order).sort(),
			[...usage.order.keys()].sort(),
		);
		assert.strictEqual(stored.quotes, usage.quotes);
	});

	test("save and load across a quiet stretch release frames on the same quote", () => {
		const quiet = SEASON_START + WEEKS + USAGE_HORIZON_WEEKS * 2;
		const memory = fill(emptyQuoteUsage());
		const loaded = roundTrip(fill(emptyQuoteUsage()), quiet);
		const after = (usage: QuoteUsage) =>
			run(usage, makeSeededRandom(11), quiet, WEEKS);
		const expected = after(memory);
		assert.isTrue(expected.some((ids) => ids !== undefined));
		assert.deepEqual(after(loaded), expected);
	});

	test("loading drops rotation entries for frames that no longer exist", () => {
		const usage = fill(emptyQuoteUsage());
		const stored = serializeQuoteUsage(usage, SEASON_START + WEEKS);
		const withGone = {
			...stored,
			order: { ...stored.order, "trade.justify.candid.lead.gone": 3 },
		};
		const loaded = deserializeQuoteUsage(withGone);
		assert.isFalse(loaded.order.has("trade.justify.candid.lead.gone"));
		assert.deepEqual(loaded.order, usage.order);
	});

	test("rejects a malformed or unversioned record", () => {
		const good = serializeQuoteUsage(
			fill(emptyQuoteUsage()),
			SEASON_START + WEEKS,
		);
		const bad: unknown[] = [
			null,
			[],
			{ ...good, version: 2 },
			{ ...good, quotes: -1 },
			{ ...good, league: { a: "x" } },
			{ ...good, order: [] },
			{ ...good, gm: { abc: {} } },
			{ ...good, gm: { 1: { a: null } } },
		];
		for (const value of bad) {
			assert.throws(
				() => deserializeQuoteUsage(value),
				/quote usage/,
				JSON.stringify(value),
			);
		}
	});
});
