import { describe, expect, test } from "vitest";
import { DEFAULT_LEVEL, MAX_LEVEL } from "@fne/football";
import { EFFECTS, ticketRank, toneOf } from "./effects.ts";

describe("budget effects", () => {
	test("the default level is neutral, more spending helps and less hurts", () => {
		expect(toneOf(DEFAULT_LEVEL)).toBeUndefined();
		expect(toneOf(MAX_LEVEL)).toBe("better");
		expect(toneOf(1)).toBe("worse");
	});

	test("normal coaching reads as normal progression", () => {
		expect(EFFECTS.coaching(DEFAULT_LEVEL)[0]?.value).toBe("Normal");
	});

	test("ranks a ticket price against the other teams, highest first", () => {
		expect(ticketRank(50, [60, 40, 30])).toBe(2);
		expect(ticketRank(70, [60, 40])).toBe(1);
		expect(ticketRank(10, [60, 40])).toBe(3);
	});
});
