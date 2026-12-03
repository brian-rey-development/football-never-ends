import { describe, expect, test } from "vitest";
import { draftText, pickText } from "./moveText.ts";

describe("transaction wire text", () => {
	test("picks and draft slots read with ordinals", () => {
		expect(pickText(2030, 1)).toBe("a 2030 1st-round pick");
		expect(draftText(2, 11)).toBe("2nd round, 11th pick");
		expect(draftText(3, 22)).toBe("3rd round, 22nd pick");
	});
});
