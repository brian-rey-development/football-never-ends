import { describe, expect, test } from "vitest";
import type { DraftSlot } from "@fne/football";
import { nextUserSlot, picksAway, userPicksBefore } from "./model.ts";

const USER = 3;

const slot = (pick: number, tid: number, made = false): DraftSlot => ({
	key: `k${pick}`,
	dpid: made ? undefined : pick,
	round: 1,
	pick,
	tid,
	originalTid: tid,
	selection: made
		? { pid: pick, name: "", pos: "QB", ovr: { est: 50, lo: 45, hi: 55 } }
		: undefined,
});

const order = [
	slot(1, 0, true),
	slot(2, 1),
	slot(3, USER),
	slot(4, 2),
	slot(5, USER),
];

describe("draft order", () => {
	test("the user's next pick skips picks already made", () => {
		expect(nextUserSlot(order, [USER])?.pick).toBe(3);
	});

	test("picks away counts only picks still to be made", () => {
		expect(picksAway(order, order[1]!)).toBe(0);
		expect(picksAway(order, order[4]!)).toBe(3);
	});

	test("simming to a pick counts the user picks the AI would make on the way", () => {
		expect(userPicksBefore(order, order[4]!, [USER])).toBe(1);
		expect(userPicksBefore(order, order[2]!, [USER])).toBe(0);
	});
});
