import { assert, describe, test } from "vitest";
import { DEFAULT_LEVEL, MAX_LEVEL } from "@fne/football";
import { withSeededRandom } from "../../../test/helpers.ts";
import type { DevelopmentContext } from "../executive/coach/index.ts";
import { developSeason } from "./developSeason.ts";
import {
	developmentContext,
	NEUTRAL_PLAN,
} from "../executive/testing/internals.ts";

const SEED = 2024;
const KEYS = [
	"hgt",
	"stre",
	"spd",
	"endu",
	"thv",
	"thp",
	"tha",
	"bsc",
	"elu",
	"rtr",
	"hnd",
	"rbk",
	"pbk",
	"pcv",
	"tck",
	"prs",
	"rns",
	"kpw",
	"kac",
	"ppw",
	"pac",
] as const;
const BASE_RATING = 20;
const RATING_STEP = 7;
const RATING_SPAN = 60;
const CASES = [
	[20, DEFAULT_LEVEL],
	[24, 70],
	[26, 10],
	[29, MAX_LEVEL],
	[33, 50],
	[36, 34],
] as const;

// Produced by this function's body at the commit before head coaches existed, seed 2024
const GOLDEN_BEFORE_COACHES = [
	20, 29, 36, 49, 60, 61, 68, 76, 81, 25, 36, 40, 60, 66, 65, 80, 76, 85, 28,
	36, 45, 20, 29, 36, 46, 56, 61, 68, 77, 80, 25, 33, 40, 47, 60, 61, 69, 79,
	85, 35, 36, 43, 20, 28, 35, 42, 50, 56, 63, 71, 76, 23, 31, 37, 45, 52, 59,
	66, 73, 79, 27, 33, 40, 20, 27, 32, 41, 48, 55, 62, 69, 76, 23, 30, 37, 44,
	51, 58, 65, 72, 79, 26, 33, 40, 20, 23, 28, 36, 45, 52, 60, 66, 73, 20, 27,
	35, 41, 49, 55, 63, 70, 76, 24, 31, 37, 20, 22, 27, 32, 46, 53, 61, 67, 74,
	21, 28, 35, 43, 49, 56, 63, 70, 78, 25, 31, 38,
];

const freshRatings = () =>
	Object.fromEntries(
		KEYS.map((key, i) => [
			key,
			BASE_RATING + ((i * RATING_STEP) % RATING_SPAN),
		]),
	) as unknown as Parameters<typeof developSeason>[0];

const runCases = (context: DevelopmentContext | undefined) =>
	withSeededRandom(SEED, () =>
		CASES.flatMap(([age, level]) => {
			const ratings = freshRatings();
			developSeason(ratings, age, level, context);
			return KEYS.map((key) => ratings[key]);
		}),
	);

const SEASONS = 4000;
const YOUNG = 22;

const meanGain = (
	context: DevelopmentContext | undefined,
	keys: readonly (typeof KEYS)[number][],
) =>
	withSeededRandom(SEED, () => {
		let total = 0;
		for (let i = 0; i < SEASONS; i++) {
			const ratings = freshRatings();
			const before = freshRatings();
			developSeason(ratings, YOUNG, DEFAULT_LEVEL, context);
			for (const key of keys) {
				total += ratings[key] - before[key];
			}
		}
		return total / (SEASONS * keys.length);
	});

describe("development with an average coach and a balanced plan", () => {
	test("is exactly what it was before head coaches existed", async () => {
		assert.deepStrictEqual(await runCases(undefined), GOLDEN_BEFORE_COACHES);
	});

	test("a neutral plan needs no context and gives the same ratings", async () => {
		const context = developmentContext(0.5, NEUTRAL_PLAN);
		assert.isUndefined(context);
		assert.deepStrictEqual(await runCases(context), GOLDEN_BEFORE_COACHES);
	});
});

describe("development with a coach and a plan", () => {
	const SD = 0.15;
	const OTHERS = KEYS.filter((k) => !["thv", "thp", "tha", "hgt"].includes(k));

	test("a better developer grows young players more and a worse one less", async () => {
		const normal = NEUTRAL_PLAN;
		const none = await meanGain(undefined, KEYS);
		const good = await meanGain(developmentContext(0.5 + 2 * SD, normal), KEYS);
		const poor = await meanGain(developmentContext(0.5 - 2 * SD, normal), KEYS);
		assert.isAbove(good, none);
		assert.isBelow(poor, none);
	});

	test("hard camps grow players more than light ones", async () => {
		const hard = await meanGain(
			developmentContext(0.5, { focus: "balanced", intensity: "hard" }),
			KEYS,
		);
		const light = await meanGain(
			developmentContext(0.5, { focus: "balanced", intensity: "light" }),
			KEYS,
		);
		assert.isAbove(hard, light);
	});

	test("a focus lifts its ratings and costs the others", async () => {
		const plan = { focus: "passing", intensity: "normal" } as const;
		const focused = developmentContext(0.5, plan);
		const focusKeys = ["thv", "thp", "tha"] as const;
		assert.isAbove(
			await meanGain(focused, focusKeys),
			await meanGain(undefined, focusKeys),
		);
		assert.isBelow(
			await meanGain(focused, OTHERS),
			await meanGain(undefined, OTHERS),
		);
	});

	test("a focus leaves total growth about where it was", async () => {
		const plan = { focus: "passing", intensity: "normal" } as const;
		const TOLERANCE = 0.1;
		const total = await meanGain(developmentContext(0.5, plan), KEYS);
		assert.closeTo(total, await meanGain(undefined, KEYS), TOLERANCE);
	});

	test("a focus never softens a decline", async () => {
		const OLD = 36;
		const focused = developmentContext(0.5, {
			focus: "coverage",
			intensity: "normal",
		})!;
		const ratings = freshRatings();
		const plain = freshRatings();
		await withSeededRandom(SEED, () =>
			developSeason(ratings, OLD, DEFAULT_LEVEL, focused),
		);
		await withSeededRandom(SEED, () =>
			developSeason(plain, OLD, DEFAULT_LEVEL),
		);
		for (const key of KEYS) {
			if (ratings[key] < freshRatings()[key]) {
				assert.strictEqual(ratings[key], plain[key], key);
			}
		}
	});
});
