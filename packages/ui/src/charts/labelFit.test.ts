import { describe, expect, test } from "vitest";
import { fitsSlot, givesWay } from "./labelFit.ts";

describe("label fit", () => {
	test("a money label fits a wide column and not a phone-width one", () => {
		expect(fitsSlot(["$301.08M", "$94.22M"], 120)).toBe(true);
		expect(fitsSlot(["$301.08M", "$94.22M"], 50)).toBe(false);
	});

	test("only odd labels give way, and only when crowded", () => {
		expect([0, 1, 2, 3].map((i) => givesWay(i, true))).toEqual([
			false,
			true,
			false,
			true,
		]);
		expect(givesWay(1, false)).toBe(false);
	});
});
