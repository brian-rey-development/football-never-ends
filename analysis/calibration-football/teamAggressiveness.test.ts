import { logistic } from "@fne/kernel";
import { assert, describe, test } from "vitest";
import { boundedLogit } from "@fne/football/sim";
import {
	persistenceIntervals,
	summarizeSpread,
	type TeamSeason,
} from "./teamAggressiveness.ts";

const TEAMS = 500;
const SEASONS = 5;
const DECISIONS_PER_SEASON = 60;
const TRUE_SD = 0.4;
const TRUE_PERSISTENCE = 0.7;
const SEED_MULTIPLIER = 0x6d2b79f5;
const SD_TOLERANCE = 0.06;
const PERSISTENCE_TOLERANCE = 0.12;
const INTERVAL_SLACK = 0.05;
const MAX_INTERVAL_WIDTH = 0.3;

const seededRandom = (seed: number) => {
	let state = seed;
	return () => {
		state = (state + SEED_MULTIPLIER) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
	};
};

const gaussian = (random: () => number) =>
	Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

const synthetic = (persistence: number): TeamSeason[] => {
	const random = seededRandom(11);
	const fresh = Math.sqrt(1 - persistence ** 2);
	const rows: TeamSeason[] = [];
	for (let team = 0; team < TEAMS; team += 1) {
		let value = gaussian(random);
		for (let season = 0; season < SEASONS; season += 1) {
			value =
				season === 0 ? value : persistence * value + fresh * gaussian(random);
			const expected = Array.from(
				{ length: DECISIONS_PER_SEASON },
				() => 0.1 + 0.8 * random(),
			);
			const goes = expected.filter(
				(p) => random() < logistic(boundedLogit(p) + TRUE_SD * value),
			).length;
			rows.push({ team: String(team), season: 2000 + season, expected, goes });
		}
	}
	return rows;
};

describe("summarizeSpread", () => {
	test("recovers the spread and persistence it was generated with", () => {
		const spread = summarizeSpread(synthetic(TRUE_PERSISTENCE));
		assert.closeTo(spread.trueSd, TRUE_SD, SD_TOLERANCE);
		assert.closeTo(
			spread.persistenceUncapped,
			TRUE_PERSISTENCE,
			PERSISTENCE_TOLERANCE,
		);
		assert.closeTo(
			spread.persistenceLag2,
			TRUE_PERSISTENCE ** 2,
			PERSISTENCE_TOLERANCE,
		);
	});

	test("separates a fading tendency from a permanent one at two seasons apart", () => {
		const fading = summarizeSpread(synthetic(0.5));
		const permanent = summarizeSpread(synthetic(0.999));
		assert.isBelow(fading.persistenceLag2, fading.persistenceUncapped - 0.15);
		assert.closeTo(
			permanent.persistenceLag2,
			permanent.persistenceUncapped,
			0.1,
		);
	});
});

describe("persistenceIntervals", () => {
	test("brackets the estimate and lies near the persistence it was generated with", () => {
		const rows = synthetic(TRUE_PERSISTENCE);
		const estimate = summarizeSpread(rows).persistenceUncapped;
		const [interval] = persistenceIntervals(rows, [1]);
		assert.isBelow(interval!.low, estimate);
		assert.isAbove(interval!.high, estimate);
		assert.isBelow(interval!.low - INTERVAL_SLACK, TRUE_PERSISTENCE);
		assert.isAbove(interval!.high + INTERVAL_SLACK, TRUE_PERSISTENCE);
		assert.isBelow(interval!.high - interval!.low, MAX_INTERVAL_WIDTH);
	});
});
