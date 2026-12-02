import { makeSeededRandom } from "@fne/kernel";
import { assert, describe, test } from "vitest";
import { ovr } from "../players/ovr.ts";
import { SCOUTING_CONSTANTS } from "./constants.ts";
import { POSITIONS, RATINGS } from "../constants.ts";
import type { PlayerRatings } from "../types.ts";
import {
	getOvrDependencies,
	getOvrNoiseVariance,
	getSensitivity,
	getSlopes,
} from "./ovr.ts";
import { asRecord, MAX_RATING } from "./ratings.ts";

const SEED = 8_801;
const ROWS_PER_POSITION = 40;
const VALUES = [0, 1, 7, 33, 50, 71, 99, 100];
const EXTREMES = [0, 100];

const random = makeSeededRandom(SEED);

const makeRow = (pos: string, pick: () => number): PlayerRatings => {
	const row: Record<string, unknown> = { pos, season: 2016, ovr: 0, pot: 0 };
	for (const key of RATINGS) {
		row[key] = pick();
	}
	return row as unknown as PlayerRatings;
};

const randomRating = () => Math.floor(random() * (MAX_RATING + 1));
const extremeRating = () =>
	random() < 0.5
		? EXTREMES[0]!
		: random() < 0.5
			? EXTREMES[1]!
			: randomRating();

// What getSlopes did before it left out the ratings that ovr is not made of: a probe for every rating that has error
const probeEverything = (
	estimated: PlayerRatings,
	noiseSds: Record<string, number>,
) => {
	const scratch = { ...estimated };
	const slopes: Record<string, number> = {};
	for (const [key, sd] of Object.entries(noiseSds)) {
		if (sd !== 0) {
			slopes[key] = getSensitivity(
				scratch,
				key,
				SCOUTING_CONSTANTS.SENSITIVITY_STEP,
			);
		}
	}
	return slopes;
};

const makeNoise = (zeroShare: number) =>
	Object.fromEntries(
		RATINGS.map((key) => [key, random() < zeroShare ? 0 : random() * 9 + 0.5]),
	);

const assertSameSlopes = (
	row: PlayerRatings,
	noiseSds: Record<string, number>,
) => {
	const expected = probeEverything(row, noiseSds);
	const actual = getSlopes(row, noiseSds);
	assert.deepEqual(Object.keys(actual), Object.keys(expected));
	for (const key of Object.keys(expected)) {
		assert.isTrue(
			Object.is(actual[key], expected[key]),
			`${row.pos} ${key} ${actual[key]} ${expected[key]}`,
		);
	}
};

describe("ratings that the ovr of a position is made of", () => {
	test("every position has some, and not every rating is one of them", () => {
		for (const pos of POSITIONS) {
			const found = getOvrDependencies(pos);
			assert.isAbove(found?.size ?? 0, 0, pos);
			assert.isBelow(found!.size, RATINGS.length, pos);
		}
	});

	test("ovr does not move with any rating that is not one of them", () => {
		for (const pos of POSITIONS) {
			const found = getOvrDependencies(pos)!;
			for (let i = 0; i < ROWS_PER_POSITION; i++) {
				const row = makeRow(pos, i % 2 === 0 ? randomRating : extremeRating);
				const before = ovr(row, pos);
				for (const key of RATINGS.filter((rating) => !found.has(rating))) {
					const ratings = asRecord(row);
					const original = ratings[key]!;
					for (const value of VALUES) {
						ratings[key] = value;
						assert.strictEqual(ovr(row, pos), before, `${pos} ${key}`);
					}
					ratings[key] = original;
				}
			}
		}
	});

	test("ovr moves with every rating that is one of them, for some row", () => {
		for (const pos of POSITIONS) {
			for (const key of getOvrDependencies(pos)!) {
				const moved = Array.from({ length: ROWS_PER_POSITION }, () =>
					makeRow(pos, randomRating),
				).some((row) => {
					const ratings = asRecord(row);
					const original = ratings[key]!;
					ratings[key] = 0;
					const low = ovr(row, pos);
					ratings[key] = MAX_RATING;
					return ovr(row, pos) !== low || original === -1;
				});
				assert.isTrue(moved, `${pos} ${key}`);
			}
		}
	});

	test("a position nobody knows has none, so every rating is probed", () => {
		assert.isUndefined(getOvrDependencies("XX"));
	});
});

describe("getSlopes gives what a probe of every rating gives", () => {
	for (const pos of POSITIONS) {
		test(pos, () => {
			for (let i = 0; i < ROWS_PER_POSITION; i++) {
				const row = makeRow(pos, i % 2 === 0 ? randomRating : extremeRating);
				assertSameSlopes(row, makeNoise(i % 3 === 0 ? 0.3 : 0));
			}
		});
	}

	test("with a rating that is not a number, where every slope is not one", () => {
		for (const pos of POSITIONS) {
			const row = makeRow(pos, randomRating);
			for (const bad of [Number.NaN, Number.POSITIVE_INFINITY, -5, 250]) {
				const dependent = [...getOvrDependencies(pos)!][0]!;
				const independent = RATINGS.find(
					(key) => !getOvrDependencies(pos)!.has(key),
				)!;
				for (const key of [dependent, independent]) {
					const broken = { ...row } as PlayerRatings;
					asRecord(broken)[key] = bad;
					assertSameSlopes(broken, makeNoise(0));
				}
			}
		}
	});
});

// What getOvrNoiseVariance did before it stopped building a list of pairs
const reduceVariance = (
	slopes: Record<string, number>,
	noiseSds: Record<string, number>,
) =>
	Object.entries(slopes).reduce(
		(total, [key, slope]) => total + (slope * noiseSds[key]!) ** 2,
		0,
	);

describe("getOvrNoiseVariance gives what summing the pairs gave", () => {
	test("for the slopes of every position, bit for bit", () => {
		for (const pos of POSITIONS) {
			for (let i = 0; i < ROWS_PER_POSITION; i++) {
				const row = makeRow(pos, randomRating);
				const noiseSds = makeNoise(i % 2 === 0 ? 0.3 : 0);
				const slopes = getSlopes(row, noiseSds);
				assert.isTrue(
					Object.is(
						getOvrNoiseVariance(slopes, noiseSds),
						reduceVariance(slopes, noiseSds),
					),
				);
			}
		}
	});

	test("for no slopes, and for slopes that are not numbers", () => {
		assert.isTrue(Object.is(getOvrNoiseVariance({}, {}), 0));
		const slopes = {
			tha: Number.NaN,
			thv: -0.5,
			thp: Number.POSITIVE_INFINITY,
		};
		const noiseSds = { tha: 2, thv: 3, thp: 0 };
		assert.isTrue(
			Object.is(
				getOvrNoiseVariance(slopes, noiseSds),
				reduceVariance(slopes, noiseSds),
			),
		);
	});
});
