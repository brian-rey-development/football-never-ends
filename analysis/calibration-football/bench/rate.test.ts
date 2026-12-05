import { assert, describe, test } from "vitest";
import {
	TOLERANCE_FLOORS,
	TOLERANCE_Z,
	judge,
	toleranceFor,
	type Rate,
} from "./rate.ts";

const NFL_GAMES = 816;
const rate = (patch: Partial<Rate> = {}): Rate => ({
	id: "pass_rate_all",
	name: "Pass rate, Overall",
	group: "Pass rate",
	unit: "pct",
	target: 60,
	se: 0.5,
	...patch,
});

describe("toleranceFor", () => {
	test("is three standard errors of the difference between the two samples", () => {
		const expected = TOLERANCE_Z * 0.5 * Math.sqrt(1 + NFL_GAMES / 400);
		assert.closeTo(toleranceFor(rate(), 400, NFL_GAMES), expected, 1e-12);
	});

	test("tightens as the simulated sample grows, down to the nflverse error alone", () => {
		const quick = toleranceFor(rate(), 400, NFL_GAMES);
		const full = toleranceFor(rate(), 2000, NFL_GAMES);
		const huge = toleranceFor(rate(), 1e9, NFL_GAMES);
		assert.isBelow(full, quick);
		assert.closeTo(huge, TOLERANCE_Z * 0.5, 1e-3);
	});

	test("never falls under the floor of its unit", () => {
		assert.strictEqual(
			toleranceFor(rate({ se: 0 }), 400, NFL_GAMES),
			TOLERANCE_FLOORS.pct,
		);
		assert.strictEqual(
			toleranceFor(rate({ se: 0.001, unit: "count" }), 400, NFL_GAMES),
			TOLERANCE_FLOORS.count,
		);
	});
});

describe("judge", () => {
	const tolerance = toleranceFor(rate(), 400, NFL_GAMES);

	test("passes a value inside the tolerance on either side, and at its edge", () => {
		assert.isTrue(judge(rate(), 60 + tolerance - 0.01, 400, NFL_GAMES).pass);
		assert.isTrue(judge(rate(), 60 - tolerance + 0.01, 400, NFL_GAMES).pass);
		assert.isTrue(judge(rate(), 60 + tolerance, 400, NFL_GAMES).pass);
	});

	test("fails a value outside the tolerance on either side", () => {
		assert.isFalse(judge(rate(), 60 + tolerance + 0.01, 400, NFL_GAMES).pass);
		assert.isFalse(judge(rate(), 60 - tolerance - 0.01, 400, NFL_GAMES).pass);
	});

	test("a rate the simulation never measured fails instead of passing by default", () => {
		assert.isFalse(judge(rate(), null, 400, NFL_GAMES).pass);
	});

	test("carries the tolerance it used", () => {
		assert.strictEqual(judge(rate(), 60, 400, NFL_GAMES).tolerance, tolerance);
	});
});
