import { describe, expect, test } from "vitest";
import { capStateOf } from "./cap.ts";

describe("trade cap state", () => {
	test("a hard cap blocks a deal that leaves the team over the cap and paying more", () => {
		const state = capStateOf({ before: 290, after: 317 }, 301_000, "hard");
		expect(state.cap).toBe(301);
		expect(state.over).toBeCloseTo(16);
		expect(state.blocks).toBe(true);
	});

	test("a team already over the cap may still shed salary under a hard cap", () => {
		expect(
			capStateOf({ before: 320, after: 310 }, 301_000, "hard").blocks,
		).toBe(false);
	});

	test("a soft cap never blocks on payroll alone, and no cap has no line to cross", () => {
		expect(
			capStateOf({ before: 290, after: 317 }, 301_000, "soft").blocks,
		).toBe(false);
		const none = capStateOf({ before: 290, after: 317 }, 301_000, "none");
		expect(none.cap).toBeUndefined();
		expect(none.over).toBe(0);
	});
});
