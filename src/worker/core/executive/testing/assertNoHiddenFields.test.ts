import { assert, describe, test } from "vitest";
import type { GmExecutive } from "../../../../common/executiveTypes.ts";
import { makeKitGm } from "./evidenceKit.ts";
import { sentinelGm as fixtureGm } from "./sentinelGm.ts";
import { NEUTRAL_TRAITS } from "../kernel/traits.ts";
import {
	HIDDEN_KEYS,
	assertNoHiddenFields,
	sentinelsFor,
} from "./assertNoHiddenFields.ts";
import type { Sentinels } from "./assertNoHiddenFields.ts";

const TRAIT_SENTINEL = 0.123456;
const VOICE_SENTINEL = 0.654321;
const TIC_ID = "zxQuuxTic";
const FRAME_ID = "trade.justify.candid.lead.99";

const sentinelGm = (): GmExecutive => ({
	...makeKitGm(1, [{ tid: 1, start: { season: 2020, phase: 1 } }]),
	archetype: "opportunist",
	traits: { ...NEUTRAL_TRAITS, winNow: TRAIT_SENTINEL },
	voice: {
		sentenceParts: 2,
		formality: VOICE_SENTINEL,
		bluntness: 0.5,
		tics: [TIC_ID],
		ticRate: 0.5,
	},
	quotes: [
		{
			season: 2020,
			week: 3,
			occasion: "signing",
			text: "We like him.",
			frameIds: [FRAME_ID],
		},
	],
});

const sentinels = (): Sentinels => sentinelsFor([sentinelGm()]);

const clean = {
	gm: { eid: 1, firstName: "Ann", gender: "female", background: "analytics" },
	quotes: [{ text: "Realistically, we are fine.", season: 2020, week: 3 }],
	rows: [{ tid: 4, record: { won: 9, lost: 8 } }],
};

const failsAt = (payload: unknown, path: string) => {
	assert.throws(
		() => assertNoHiddenFields(payload, sentinels()),
		new RegExp(path.replace(/[$[\]]/g, String.raw`\$&`)),
	);
};

describe("assertNoHiddenFields", () => {
	test("a clean payload passes, and background and gender are not hidden", () => {
		assertNoHiddenFields(clean, sentinels());
		assert.notInclude(HIDDEN_KEYS, "background");
		assert.notInclude(HIDDEN_KEYS, "gender");
	});

	test("a planted traits key throws with its path", () => {
		failsAt({ rows: [{ gm: { traits: {} } }] }, "$.rows[0].gm.traits");
	});

	test("every hidden key is caught, in any case", () => {
		for (const key of HIDDEN_KEYS) {
			failsAt({ a: { [key.toUpperCase()]: 1 } }, "$.a");
		}
	});

	test("a planted archetype string in a deep array throws", () => {
		failsAt({ a: [{ b: [["x", "opportunist"]] }] }, "$.a[0].b[0][1]");
		failsAt({ a: { b: "an Opportunist type" } }, "$.a.b");
	});

	test("a planted trait or voice number throws, even inside a string", () => {
		failsAt({ a: { b: [TRAIT_SENTINEL] } }, "$.a.b[0]");
		failsAt({ a: VOICE_SENTINEL }, "$.a");
		failsAt({ a: `score ${TRAIT_SENTINEL} here` }, "$.a");
	});

	test("a planted frame id throws, alone or inside a longer string", () => {
		failsAt({ a: FRAME_ID }, "$.a");
		failsAt({ a: `see ${FRAME_ID}.` }, "$.a");
	});

	test("a planted tic id throws as a whole value, but a quote using the tic's words does not", () => {
		failsAt({ a: { tic: TIC_ID } }, "$.a.tic");
		assertNoHiddenFields({ text: "zxQuuxTic is not said aloud" }, sentinels());
	});

	test("a sentinel used as a key throws", () => {
		failsAt({ a: { [TIC_ID]: 1 } }, "$.a");
	});

	test("it walks Maps and Sets and survives cycles", () => {
		failsAt({ a: new Map([["k", { traits: 1 }]]) }, "$.a");
		failsAt({ a: new Set([FRAME_ID]) }, "$.a");
		const loop: Record<string, unknown> = { name: "ok" };
		loop.self = loop;
		assertNoHiddenFields(loop, sentinels());
	});

	test("a real number that merely matches a common trait value is not a leak", () => {
		const neutral = sentinelsFor([makeKitGm(2, [])]);
		assert.strictEqual(neutral.numbers.length, 0);
		assertNoHiddenFields({ n: 0.5, m: 1, k: 0 }, neutral);
	});
});

describe("sentinelsFor", () => {
	test("collects archetype, tics, frame ids and distinctive numbers", () => {
		const found = sentinels();
		assert.include(found.tokens, "opportunist");
		assert.include(found.strings, TIC_ID);
		assert.include(found.strings, FRAME_ID);
		assert.include(found.numbers, TRAIT_SENTINEL);
		assert.include(found.numbers, VOICE_SENTINEL);
	});

	test("includes every memory's valence and intensity", () => {
		const gm = fixtureGm(2, 4);
		const found = sentinelsFor([gm]);
		for (const memory of gm.memories) {
			assert.include(found.numbers, memory.valence);
			assert.include(found.numbers, memory.intensity);
		}
	});
});
