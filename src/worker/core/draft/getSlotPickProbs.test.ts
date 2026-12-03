import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { mockIDBLeague, resetCache, resetG } from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import { getSlotPickProbs } from "./getSlotPickProbs.ts";
import { range } from "../../../common/utils.ts";

const NUM_TEAMS = 30;

// Each slot gets exactly one pick, and each pick goes to exactly one slot
const assertValidProbs = (probs: number[][]) => {
	assert.strictEqual(probs.length, NUM_TEAMS);
	for (const row of probs) {
		assert.strictEqual(row.length, NUM_TEAMS);
		assert.closeTo(Math.sumPrecise(row), 1, 1e-9);
	}
	for (let pick = 0; pick < NUM_TEAMS; pick++) {
		assert.closeTo(Math.sumPrecise(probs.map((row) => row[pick]!)), 1, 1e-9);
	}
};

// For when the order is known with certainty
const getPicks = (probs: number[][]) => {
	return probs.map((row) => row.indexOf(1));
};

beforeAll(async () => {
	resetG();
	await resetCache({});
	idb.league = mockIDBLeague();
	g.setWithoutSavingToDB("playIn", true);
});
afterAll(() => {
	resetG();
});

describe("no lottery", () => {
	for (const round of [1, 2]) {
		test(`noLottery, round ${round}`, async () => {
			const probs = await getSlotPickProbs({
				season: g.get("season"),
				draftType: "noLottery",
				round,
				numTeams: NUM_TEAMS,
			});
			assertValidProbs(probs);
			assert.deepStrictEqual(getPicks(probs), range(NUM_TEAMS));
		});

		test(`noLotteryReverse, round ${round}`, async () => {
			const probs = await getSlotPickProbs({
				season: g.get("season"),
				draftType: "noLotteryReverse",
				round,
				numTeams: NUM_TEAMS,
			});
			assertValidProbs(probs);
			assert.deepStrictEqual(getPicks(probs), range(NUM_TEAMS).reverse());
		});

		test(`random, round ${round}`, async () => {
			const probs = await getSlotPickProbs({
				season: g.get("season"),
				draftType: "random",
				round,
				numTeams: NUM_TEAMS,
			});
			assertValidProbs(probs);
			for (const row of probs) {
				for (const prob of row) {
					assert.closeTo(prob, 1 / NUM_TEAMS, 1e-9);
				}
			}
		});
	}
});
