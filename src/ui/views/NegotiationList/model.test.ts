import { describe, expect, test } from "vitest";
import type { MarketPlayer } from "../../../common/footballMarket.ts";
import { isOverHardCap, totalAsk, willingOf } from "./model.ts";

const player = (asking: number, willing: boolean) =>
	({
		asking,
		mood: { willing, probWilling: willing ? 1 : 0, traits: [] },
	}) as unknown as MarketPlayer;

describe("re-signing totals", () => {
	const players = [player(3000, true), player(2000, false), player(1000, true)];

	test("only willing players count toward what signing all costs", () => {
		expect(totalAsk(willingOf(players))).toBe(4000);
	});

	test("a hard cap blocks signing all when the willing asks exceed cap space", () => {
		expect(isOverHardCap(players, 3500, true)).toBe(true);
		expect(isOverHardCap(players, 4000, true)).toBe(false);
		expect(isOverHardCap(players, 0, false)).toBe(false);
	});
});
