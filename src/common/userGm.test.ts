import { describe, expect, test } from "vitest";
import {
	MAX_GM_NAME_LENGTH,
	cleanGmName,
	hasGmName,
	newFaceSeed,
} from "./userGm.ts";

describe("user GM", () => {
	test("a face seed is never 0, which means no face was drawn", () => {
		expect(newFaceSeed(() => 0)).toBe(1);
		expect(newFaceSeed(() => 0.999_999_999)).toBeGreaterThan(1);
	});

	test("names are trimmed and capped", () => {
		expect(cleanGmName("  Ana  ")).toBe("Ana");
		expect(cleanGmName("x".repeat(60))).toHaveLength(MAX_GM_NAME_LENGTH);
	});

	test("a GM needs both a first and a last name", () => {
		expect(hasGmName("Ana", "Ruiz")).toBe(true);
		expect(hasGmName("Ana", "  ")).toBe(false);
		expect(hasGmName("", "Ruiz")).toBe(false);
	});
});
