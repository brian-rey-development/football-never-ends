import { assert, describe, test } from "vitest";
import { scoutedTeamRating, type ScoutedEntry } from "./scoutedRating.ts";

const HEALTHY = { type: "Healthy", gamesRemaining: 0 };
const QB_EST = 70;
const QB_LO = 60;
const QB_HI = 80;

const qb = (ovrRange?: [number, number]): ScoutedEntry => ({
	injury: HEALTHY,
	ratings: { ovr: QB_EST, ovrRange, pos: "QB", ovrs: { QB: QB_EST } },
});

describe("scoutedTeamRating", () => {
	test("is a point when the scouts know every player exactly", () => {
		const { est, lo, hi } = scoutedTeamRating([qb([QB_EST, QB_EST])]);
		assert.strictEqual(lo, Math.round(est));
		assert.strictEqual(hi, Math.round(est));
	});

	test("brackets the estimate when a starter's range is wide", () => {
		const { est, lo, hi } = scoutedTeamRating([qb([QB_LO, QB_HI])]);
		assert.isBelow(lo, est);
		assert.isAbove(hi, est);
	});

	test("treats a player without a range as known exactly", () => {
		const exact = scoutedTeamRating([qb([QB_EST, QB_EST])]);
		assert.deepStrictEqual(scoutedTeamRating([qb()]), exact);
	});
});
