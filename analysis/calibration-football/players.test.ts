import { assert, describe, test } from "vitest";
import { consecutivePairs, stability } from "./players.ts";
import type { PlayerSeason } from "./types.ts";

const season = (
	playerId: string,
	period: number,
	value: number,
): PlayerSeason => ({
	playerId,
	period,
	value,
});

describe("consecutivePairs", () => {
	test("pairs a player's adjacent periods only", () => {
		const pairs = consecutivePairs([
			season("a", 0, 1),
			season("a", 1, 2),
			season("a", 3, 4),
			season("b", 1, 5),
		]);
		assert.deepEqual(
			pairs.map((p) => [p.first.value, p.second.value]),
			[[1, 2]],
		);
	});

	test("the same period of two players is not a pair", () => {
		assert.lengthOf(
			consecutivePairs([season("a", 0, 1), season("b", 1, 2)]),
			0,
		);
	});

	test("keeps pairs from different players apart", () => {
		const pairs = consecutivePairs([
			season("a", 0, 1),
			season("a", 1, 2),
			season("b", 0, 3),
			season("b", 1, 4),
		]);
		assert.lengthOf(pairs, 2);
	});
});

describe("stability", () => {
	test("correlates consecutive periods of the same player", () => {
		const seasons = [10, 20, 30, 40].flatMap((v, i) => [
			season(`p${i}`, 0, v),
			season(`p${i}`, 1, v + 1),
		]);
		const result = stability(seasons);
		assert.strictEqual(result.n, 4);
		assert.approximately(result.r!, 1, 1e-9);
	});

	test("counts distinct players, not the pairs one player contributes", () => {
		const seasons = [10, 20, 30].flatMap((v, i) => [
			season(`p${i}`, 0, v),
			season(`p${i}`, 1, v + 1),
			season(`p${i}`, 2, v + 2),
		]);
		assert.lengthOf(consecutivePairs(seasons), 6);
		assert.strictEqual(stability(seasons).n, 3);
	});
});
