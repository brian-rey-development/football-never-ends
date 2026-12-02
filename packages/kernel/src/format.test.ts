import { describe, expect, test } from "vitest";
import {
	MINUS_SIGN,
	ordinal,
	pct,
	plural,
	signed,
	upperCaseFirstLetter,
} from "./format.ts";

describe("signed", () => {
	test("puts + before a gain and the true minus sign before a loss", () => {
		expect(signed(3)).toBe("+3");
		expect(signed(-3)).toBe(`${MINUS_SIGN}3`);
		expect(MINUS_SIGN).toBe("−");
	});

	test("uses the digits asked for", () => {
		expect(signed(1.234, 2)).toBe("+1.23");
		expect(signed(-1.236, 2)).toBe(`${MINUS_SIGN}1.24`);
	});

	test("leaves zero unsigned, also when rounding makes it zero", () => {
		expect(signed(0)).toBe("0");
		expect(signed(-0)).toBe("0");
		expect(signed(0.004, 2)).toBe("0.00");
		expect(signed(-0.004, 2)).toBe("0.00");
	});

	test("trims trailing zeros on request", () => {
		expect(signed(5, 2, { trim: true })).toBe("+5");
		expect(signed(-0.5, 2, { trim: true })).toBe(`${MINUS_SIGN}0.5`);
		expect(signed(0.001, 2, { trim: true })).toBe("0");
	});
});

describe("pct", () => {
	test("turns a share into a percentage", () => {
		expect(pct(0.5)).toBe("50%");
		expect(pct(1)).toBe("100%");
		expect(pct(0)).toBe("0%");
	});

	test("takes decimal digits", () => {
		expect(pct(0.12345, 1)).toBe("12.3%");
		expect(pct(0.5, 2)).toBe("50.00%");
	});

	test("does not clamp", () => {
		expect(pct(1.5)).toBe("150%");
		expect(pct(-0.25)).toBe("-25%");
		expect(pct(-0.001)).toBe("0%");
		expect(pct(-0.0004, 1)).toBe("0.0%");
	});
});

describe("plural", () => {
	test("keeps the word for exactly one", () => {
		expect(plural("player", 1)).toBe("player");
	});

	test("adds s for every other count, zero included", () => {
		expect(plural("player", 0)).toBe("players");
		expect(plural("player", 2)).toBe("players");
		expect(plural("player", 1.5)).toBe("players");
		expect(plural("player", -1)).toBe("players");
	});

	test("takes an irregular form", () => {
		expect(plural("man", 3, "men")).toBe("men");
		expect(plural("man", 1, "men")).toBe("man");
	});
});

describe("ordinal", () => {
	test("uses st, nd and rd after 1, 2 and 3", () => {
		expect([1, 2, 3, 21, 22, 23, 101].map(ordinal)).toEqual([
			"1st",
			"2nd",
			"3rd",
			"21st",
			"22nd",
			"23rd",
			"101st",
		]);
	});

	test("uses th for the teens and for everything else", () => {
		expect([0, 4, 10, 11, 12, 13, 14, 111, 112, 113, 120].map(ordinal)).toEqual(
			[
				"0th",
				"4th",
				"10th",
				"11th",
				"12th",
				"13th",
				"14th",
				"111th",
				"112th",
				"113th",
				"120th",
			],
		);
	});

	test("reads a negative number by its size", () => {
		expect(ordinal(-1)).toBe("-1st");
		expect(ordinal(-12)).toBe("-12th");
	});

	test("follows the English ordinal rules of Intl for every number up to 1000", () => {
		const rules = new Intl.PluralRules("en-US", { type: "ordinal" });
		const suffix = {
			one: "st",
			two: "nd",
			few: "rd",
			other: "th",
			zero: "th",
			many: "th",
		};
		for (let n = 0; n <= 1000; n++) {
			expect(ordinal(n)).toBe(`${n}${suffix[rules.select(n)]}`);
		}
	});
});

describe("upperCaseFirstLetter", () => {
	test("capitalizes the first letter and keeps the rest", () => {
		expect(upperCaseFirstLetter("pssYds")).toBe("PssYds");
		expect(upperCaseFirstLetter("")).toBe("");
	});
});
