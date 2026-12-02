import { assert, describe, test } from "vitest";
import { TEST_SETTINGS } from "../testing/fixtures.ts";
import { chooseTry, type TryHost } from "./twoPoint.ts";

const GOOD_KICKER = 0.95;
const BAD_KICKER = 0.2;
const LAST_QUARTER = 4;
const FIRST_QUARTER = 1;

const host = ({
	draws = [],
	xp = GOOD_KICKER,
	twoPointConversions = true,
}: {
	draws?: number[];
	xp?: number;
	twoPointConversions?: boolean;
}): TryHost & { drawn: () => number } => {
	let index = 0;
	return {
		settings: { ...TEST_SETTINGS, twoPointConversions },
		rules: { probMadeFieldGoal: () => xp },
		rng: () => {
			const draw = draws[index];
			index += 1;
			if (draw === undefined) {
				throw new Error("unexpected draw");
			}
			return draw;
		},
		drawn: () => index,
	};
};

describe("chooseTry", () => {
	test("kicks without a draw when the league has no two-point tries", () => {
		const sim = host({ twoPointConversions: false });
		assert.strictEqual(chooseTry(sim, 5, LAST_QUARTER), "extraPoint");
		assert.strictEqual(sim.drawn(), 0);
	});

	test("goes for two without a draw when the kicker is worse than the try", () => {
		const sim = host({ xp: BAD_KICKER });
		assert.strictEqual(chooseTry(sim, 0, FIRST_QUARTER), "twoPointConversion");
		assert.strictEqual(sim.drawn(), 0);
	});

	test("reads the late chart after the down-two draw", () => {
		const downFive = host({});
		assert.strictEqual(
			chooseTry(downFive, 5, LAST_QUARTER),
			"twoPointConversion",
		);
		assert.strictEqual(downFive.drawn(), 0);
		const downTwo = host({ draws: [0.9] });
		assert.strictEqual(
			chooseTry(downTwo, 2, LAST_QUARTER),
			"twoPointConversion",
		);
		assert.strictEqual(downTwo.drawn(), 1);
	});

	test("falls back to a draw off the chart or early in the game", () => {
		const offChart = host({ draws: [0.5] });
		assert.strictEqual(chooseTry(offChart, 3, LAST_QUARTER), "extraPoint");
		const early = host({ draws: [0.99] });
		assert.strictEqual(
			chooseTry(early, 5, FIRST_QUARTER),
			"twoPointConversion",
		);
	});
});
