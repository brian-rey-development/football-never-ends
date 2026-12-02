import { assert, describe, test, vi } from "vitest";
import { PASS_LOCATIONS, RUN_LANES } from "../model/matchModel/locations.ts";
import {
	PASS_LOCATION_RATES,
	RUN_LANE_RATES,
} from "../generated/matchModel.ts";
import {
	drawPassLocation,
	drawRunLane,
	hashUnit,
	type PlayKey,
} from "./playLocation.ts";

const DRAWS = 60000;
const TOLERANCE = 0.015;

const keyAt = (i: number, yds: number): PlayKey => ({
	gameId: 1 + (i % 97),
	quarter: 1 + (i % 4),
	clock: (i * 7) % 900,
	scrimmage: 1 + ((i * 13) % 99),
	down: 1 + (i % 4),
	toGo: 1 + (i % 15),
	yds,
});

const share = <T>(draws: T[], value: T) =>
	draws.filter((d) => d === value).length / draws.length;

describe("hashUnit", () => {
	test("is the same for the same parts and spreads evenly over [0, 1)", () => {
		assert.strictEqual(hashUnit([1, 2.5, 3]), hashUnit([1, 2.5, 3]));
		const units = Array.from({ length: DRAWS }, (_, i) => hashUnit([i, 7]));
		assert.isTrue(units.every((u) => u >= 0 && u < 1));
		const lowHalf = units.filter((u) => u < 0.5).length / units.length;
		assert.approximately(lowHalf, 0.5, TOLERANCE);
	});

	test("changes when any part changes", () => {
		assert.notStrictEqual(hashUnit([1, 2, 3]), hashUnit([1, 2, 4]));
		assert.notStrictEqual(hashUnit([1, 2, 3]), hashUnit([2, 1, 3]));
	});
});

describe("drawPassLocation", () => {
	test("follows the table for a completion at medium depth", () => {
		const draws = Array.from({ length: DRAWS }, (_, i) =>
			drawPassLocation(keyAt(i, 7), "complete", 7),
		);
		const expected = PASS_LOCATION_RATES[2]![0]!;
		PASS_LOCATIONS.forEach((location, i) => {
			assert.approximately(share(draws, location), expected[i]!, TOLERANCE);
		});
	});

	test("follows the table for a deep interception", () => {
		const draws = Array.from({ length: DRAWS }, (_, i) =>
			drawPassLocation(keyAt(i, 0), "interception", 25),
		);
		const expected = PASS_LOCATION_RATES[5]![2]!;
		PASS_LOCATIONS.forEach((location, i) => {
			assert.approximately(share(draws, location), expected[i]!, TOLERANCE);
		});
	});

	test("is the same for the same play", () => {
		const key = keyAt(5, 12);
		assert.strictEqual(
			drawPassLocation(key, "incomplete", 12),
			drawPassLocation(key, "incomplete", 12),
		);
	});
});

describe("drawRunLane", () => {
	test("follows the table for a normal designed run", () => {
		const draws = Array.from({ length: DRAWS }, (_, i) =>
			drawRunLane(keyAt(i, 4), false),
		);
		RUN_LANES.forEach((lane, i) => {
			assert.approximately(
				share(draws, lane),
				RUN_LANE_RATES[0]![1]![i]!,
				TOLERANCE,
			);
		});
	});

	test("sends scrambles outside more often than designed runs", () => {
		const outside = (scramble: boolean) => {
			const draws = Array.from({ length: DRAWS }, (_, i) =>
				drawRunLane(keyAt(i, 6), scramble),
			);
			return share(draws, "leftEnd") + share(draws, "rightEnd");
		};
		assert.isAbove(outside(true), outside(false) + 0.2);
	});

	test("reads the run class from the yards gained", () => {
		const lanes = (yds: number) =>
			Array.from({ length: DRAWS }, (_, i) =>
				drawRunLane(keyAt(i, yds), false),
			);
		const breakawayEnd = share(lanes(25), "leftEnd");
		const normalEnd = share(lanes(4), "leftEnd");
		assert.isAbove(breakawayEnd, normalEnd + 0.03);
	});
});

describe("the engine's random stream", () => {
	test("is not consumed by a draw", () => {
		const random = vi.spyOn(Math, "random");
		for (let i = 0; i < 1000; i += 1) {
			drawPassLocation(keyAt(i, 5), "complete", 5);
			drawRunLane(keyAt(i, 3), i % 2 === 0);
		}
		assert.strictEqual(random.mock.calls.length, 0);
		random.mockRestore();
	});
});

test("hashUnit gives the number it gave before the mix moved to the kernel", () => {
	assert.strictEqual(hashUnit([3, 1, 12, 40, 2, 7, 5]), 0.5869208853691816);
});
