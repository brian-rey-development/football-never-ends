import { assert, beforeEach, describe, test } from "vitest";
import { resetG } from "../../../test/helpers.ts";
import g from "../../util/g.ts";
import {
	MARKET_RESERVE_MAX,
	MARKET_SKIP_SPREAD,
	ROSTER_SPOTS_KEPT_FREE,
	fillReserveOf,
	marketPositionOf,
	marketReserveOf,
	marketSkipShift,
	rosterFillTarget,
} from "./clubSituation.ts";

const NUM_TEAMS = 32;
const EPS = 1e-12;

beforeEach(() => {
	resetG();
});

describe("market position", () => {
	test("runs from 0 at the largest market to 1 at the smallest", () => {
		assert.strictEqual(marketPositionOf(1, NUM_TEAMS), 0);
		assert.strictEqual(marketPositionOf(NUM_TEAMS, NUM_TEAMS), 1);
		assert.closeTo(marketPositionOf(16.5, NUM_TEAMS), 0.5, EPS);
	});

	test("a league of one team has no small market", () => {
		assert.strictEqual(marketPositionOf(1, 1), 0);
	});
});

describe("market reserve and skip shift", () => {
	test("the largest market keeps nothing back and the smallest the most", () => {
		assert.strictEqual(marketReserveOf(0), 0);
		assert.closeTo(marketReserveOf(1), MARKET_RESERVE_MAX, EPS);
		assert.isAbove(marketReserveOf(0.75), marketReserveOf(0.25));
	});

	test("the skip shift is symmetric, so the league signs as often as before", () => {
		assert.closeTo(marketSkipShift(0), -MARKET_SKIP_SPREAD, EPS);
		assert.closeTo(marketSkipShift(1), MARKET_SKIP_SPREAD, EPS);
		const positions = Array.from({ length: NUM_TEAMS }, (_, i) =>
			marketPositionOf(i + 1, NUM_TEAMS),
		);
		const total = positions.reduce((sum, x) => sum + marketSkipShift(x), 0);
		assert.closeTo(total, 0, 1e-9);
	});
});

describe("fill reserve", () => {
	test("is the minimum contracts that still fill the roster after this signing", () => {
		const target = rosterFillTarget();
		assert.strictEqual(target, g.get("maxRosterSize") - ROSTER_SPOTS_KEPT_FREE);
		assert.strictEqual(fillReserveOf(target - 11), 10 * g.get("minContract"));
	});

	test("is zero once the roster is full", () => {
		assert.strictEqual(fillReserveOf(rosterFillTarget() - 1), 0);
		assert.strictEqual(fillReserveOf(rosterFillTarget() + 3), 0);
	});
});
