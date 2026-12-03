import { assert, describe, test } from "vitest";
import { publicEstimate, rankOf, READ_SD, starsOf } from "./reading.ts";

const SEED = 4242;
const EID = 17;
const TRUTH = 0.6;
const SAMPLES = 400;

const errorAt = (seasons: number, eid: number) =>
	publicEstimate(TRUTH, SEED, eid, "offense", seasons) - TRUTH;

const spread = (seasons: number) => {
	const errors = Array.from({ length: SAMPLES }, (_, i) => errorAt(seasons, i));
	return Math.sqrt(errors.reduce((sum, e) => sum + e * e, 0) / SAMPLES);
};

describe("publicEstimate", () => {
	test("is stable for the same person and key", () => {
		assert.strictEqual(
			publicEstimate(TRUTH, SEED, EID, "offense", 2),
			publicEstimate(TRUTH, SEED, EID, "offense", 2),
		);
	});

	test("differs between keys and people", () => {
		const base = publicEstimate(TRUTH, SEED, EID, "offense", 0);
		assert.notStrictEqual(base, publicEstimate(TRUTH, SEED, EID, "defense", 0));
		assert.notStrictEqual(
			base,
			publicEstimate(TRUTH, SEED, EID + 1, "offense", 0),
		);
	});

	test("the error shrinks with the seasons observed and keeps its sign", () => {
		const first = errorAt(0, EID);
		const later = errorAt(8, EID);
		assert.isBelow(Math.abs(later), Math.abs(first));
		assert.strictEqual(Math.sign(later), Math.sign(first));
		assert.closeTo(later, first / 3, 1e-9);
	});

	test("the spread across people matches READ_SD over the square root of the seasons", () => {
		assert.closeTo(spread(0), READ_SD, 0.02);
		assert.closeTo(spread(8), READ_SD / 3, 0.01);
	});

	test("stays on the 0 to 1 scale", () => {
		for (let eid = 0; eid < SAMPLES; eid++) {
			const high = publicEstimate(1, SEED, eid, "development", 0);
			const low = publicEstimate(0, SEED, eid, "development", 0);
			assert.isAtMost(high, 1);
			assert.isAtLeast(low, 0);
		}
	});

	test("a season count below zero reads like none", () => {
		assert.strictEqual(
			publicEstimate(TRUTH, SEED, EID, "offense", -3),
			publicEstimate(TRUTH, SEED, EID, "offense", 0),
		);
	});
});

describe("rankOf and starsOf", () => {
	const peers = Array.from({ length: 10 }, (_, i) => i / 10);

	test("the highest estimate ranks first and the lowest last", () => {
		assert.strictEqual(rankOf(0.9, peers), 1);
		assert.strictEqual(rankOf(0, peers), 10);
	});

	test("equal estimates share the better rank", () => {
		assert.strictEqual(rankOf(0.5, [0.5, 0.5, 0.2, 0.9]), 2);
	});

	test("stars follow the quintile of the peers", () => {
		const stars = peers.map((estimate) => starsOf(estimate, peers));
		assert.deepStrictEqual(stars, [1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
	});

	test("ten peers put two in each star level", () => {
		const counts = new Map<number, number>();
		for (const estimate of peers) {
			const stars = starsOf(estimate, peers);
			counts.set(stars, (counts.get(stars) ?? 0) + 1);
		}
		assert.deepStrictEqual([...counts.values()], Array(5).fill(2));
	});

	test("an empty or tiny field still gives a level from one to five", () => {
		assert.strictEqual(starsOf(0.5, []), 5);
		assert.strictEqual(starsOf(0.5, [0.5]), 5);
		assert.strictEqual(starsOf(0.1, [0.9, 0.1]), 3);
	});
});
