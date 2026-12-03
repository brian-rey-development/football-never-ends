import { afterEach, assert, describe, expect, test, vi } from "vitest";
import type { ExecutiveBackground } from "../../../../common/executiveTypes.ts";
import { lintFrame } from "./quotes/lint.ts";
import { executiveRng } from "../kernel/rng.ts";
import {
	MAX_TIC_OWNERS,
	MAX_TIC_RATE,
	MIN_TIC_RATE,
	TICS,
	drawVoice,
} from "./voice.ts";
import { TIC_WORDS } from "../../../../../tools/executive/frameContract.ts";

const SEED = 7;
const DRAWS = 500;
const MIN_FORMALITY_GAP = 0.2;
const MIN_TICS = 24;
const MAX_TIC_WORDS = 2;
const PLACES = 5;
const MAX_MID_TIC_WORDS = 2;
const TIC_IDS = new Set(TICS.map((tic) => tic.id));
const TIC_BY_ID = new Map(TICS.map((tic) => [tic.id, tic]));

const draws = (background: ExecutiveBackground) =>
	Array.from({ length: DRAWS }, (_, eid) =>
		drawVoice(background, executiveRng(SEED, eid, "voice")),
	);

const meanFormality = (background: ExecutiveBackground) => {
	const voices = draws(background);
	return voices.reduce((sum, voice) => sum + voice.formality, 0) / DRAWS;
};

afterEach(() => vi.restoreAllMocks());

describe("TICS", () => {
	test("has enough short capitalized entries with unique ids", () => {
		assert.isAtLeast(TICS.length, MIN_TICS);
		assert.strictEqual(TIC_IDS.size, TICS.length);
		for (const tic of TICS) {
			assert.isAtMost(tic.text.split(" ").length, MAX_TIC_WORDS);
			assert.strictEqual(tic.text[0], tic.text[0]!.toUpperCase());
			assert.notMatch(tic.text, /[,.\u2013\u2014]/);
			assert.deepEqual(lintFrame(tic.text), [], tic.id);
		}
	});

	test("the import tool lists the same tic words as TICS", () => {
		assert.deepEqual(
			[...TIC_WORDS],
			TICS.map((tic) => tic.text),
		);
	});

	test("offers openers, lead-ins, mid tics, trailing qualifiers and conclusion markers", () => {
		const places = new Set(TICS.flatMap((tic) => tic.places));
		assert.strictEqual(places.size, PLACES);
		assert.isTrue(TICS.some((tic) => tic.candor === true));
		for (const tic of TICS.filter((t) => t.places.includes("mid"))) {
			assert.isAtMost(tic.text.split(" ").length, MAX_MID_TIC_WORDS, tic.id);
		}
	});
});

describe("drawVoice", () => {
	test("voice is deterministic per seed and leans by background", () => {
		const spy = vi.spyOn(Math, "random");
		const a = drawVoice("analytics", executiveRng(SEED, 3, "voice"));
		const b = drawVoice("analytics", executiveRng(SEED, 3, "voice"));
		assert.deepEqual(a, b);
		const gap = meanFormality("capologist") - meanFormality("formerPlayer");
		assert.isAtLeast(gap, MIN_FORMALITY_GAP);
		for (const voice of draws("collegeScouting")) {
			assert.include([1, 2], voice.tics.length);
			assert.notDeepEqual(TIC_BY_ID.get(voice.tics[0]!)?.places, [
				"conclusion",
			]);
			assert.strictEqual(new Set(voice.tics).size, voice.tics.length);
			for (const id of voice.tics) {
				assert.isTrue(TIC_IDS.has(id));
			}
		}
		expect(spy).not.toHaveBeenCalled();
	});

	test("values stay in range and analytics leans formal", () => {
		const gap = meanFormality("analytics") - meanFormality("formerPlayer");
		assert.isAtLeast(gap, MIN_FORMALITY_GAP);
		for (const voice of draws("formerPlayer")) {
			assert.isAtLeast(voice.formality, 0);
			assert.isAtMost(voice.formality, 1);
			assert.isAtLeast(voice.bluntness, 0);
			assert.isAtMost(voice.bluntness, 1);
			assert.include([1, 2, 3], voice.sentenceParts);
			assert.isAtLeast(voice.ticRate, MIN_TIC_RATE);
			assert.isAtMost(voice.ticRate, MAX_TIC_RATE);
		}
	});

	test("a tic already owned by the cap of GMs is not drawn again", () => {
		const full = new Map(
			TICS.filter((tic) => tic.id !== "youKnow" && tic.id !== "bottomLine").map(
				(tic) => [tic.id, MAX_TIC_OWNERS] as const,
			),
		);
		for (let eid = 0; eid < DRAWS; eid++) {
			const voice = drawVoice(
				"analytics",
				executiveRng(SEED, eid, "voice"),
				full,
			);
			assert.includeMembers(["youKnow", "bottomLine"], voice.tics);
		}
	});

	test("former players are blunter than capologists", () => {
		const blunt = (background: ExecutiveBackground) =>
			draws(background).reduce((sum, voice) => sum + voice.bluntness, 0);
		assert.isAbove(blunt("formerPlayer"), blunt("capologist"));
	});
});
