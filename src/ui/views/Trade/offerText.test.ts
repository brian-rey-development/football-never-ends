import { describe, expect, test } from "vitest";
import { playerParts, productionLine } from "./offerText.ts";

const player = (ovrRange?: [number, number]) => ({
	age: 27,
	contract: { amount: 2.5, exp: 2028 },
	ratings: { pos: "WR", ovr: 50, ovrRange },
});

const money = (amount: number) => `M${amount}`;

describe("offer player line", () => {
	test("shows a narrow range on the trade screen's rounded scale instead of one number", () => {
		expect(playerParts(player([48, 52]), money)).toEqual([
			"WR",
			"age 27",
			"45–55",
			"M2.5 through 2028",
		]);
	});

	test("never shows the bare estimate when the range is unknown", () => {
		expect(playerParts(player(), money)[2]).not.toBe("50");
	});

	test("joins production with commas", () => {
		expect(productionLine({ gp: 9, keyStats: "3 tackles" })).toBe(
			"9 G, 3 tackles",
		);
		expect(productionLine({ gp: 0 })).toBe("No games this season");
	});
});
