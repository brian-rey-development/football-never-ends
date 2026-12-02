import { describe, expect, test } from "vitest";
import {
	finalWinProbability,
	snapExpectedPoints,
	valueAfter,
	type ValueSegment,
	type ValueSnap,
} from "./playValue.ts";

const SNAP: ValueSnap = {
	t: 0,
	down: 3,
	toGo: 6,
	scrimmage: 40,
	quarter: 4,
	clock: 10,
	awaitingKickoff: undefined,
	awaitingAfterTouchdown: false,
};

const segment = (
	snap: Partial<ValueSnap> = {},
	points: [number, number] = [0, 0],
	closed = true,
): ValueSegment => ({
	snap: { ...SNAP, ...snap },
	scoreBefore: [0, 3],
	points,
	timeouts: [3, 3],
	closed,
});

describe("valueAfter", () => {
	test("an offensive touchdown is worth 7", () => {
		expect(valueAfter(segment({}, [6, 0]), segment())).toBe(7);
	});

	test("a defensive touchdown is worth -7", () => {
		expect(valueAfter(segment({}, [0, 6]), segment())).toBe(-7);
	});

	test("a safety is worth -2", () => {
		expect(valueAfter(segment({}, [0, 2]), segment())).toBe(-2);
	});

	test("a kickoff next is worth 0", () => {
		expect(valueAfter(segment(), segment({ awaitingKickoff: 1 }))).toBe(0);
	});

	test("a try next is worth 0", () => {
		expect(
			valueAfter(segment(), segment({ awaitingAfterTouchdown: true })),
		).toBe(0);
	});

	test("a closed last play is worth 0", () => {
		expect(valueAfter(segment(), undefined)).toBe(0);
	});

	test("an open last play has no value yet", () => {
		expect(valueAfter(segment({}, [0, 0], false), undefined)).toBeUndefined();
	});

	test("a change of possession is worth minus the opponent's expected points", () => {
		const next = segment({ t: 1, down: 1, toGo: 10, scrimmage: 60 });
		expect(valueAfter(segment(), next)).toBe(-snapExpectedPoints(next));
	});
});

describe("snapExpectedPoints", () => {
	test("3rd and 6 at the own 40", () => {
		expect(snapExpectedPoints(segment())).toBeCloseTo(0.712, 3);
	});
});

describe("finalWinProbability", () => {
	test("a tie is a coin flip", () => {
		expect(finalWinProbability([20, 20])).toBe(0.5);
	});

	test("a shootout decides a game tied on points", () => {
		expect(finalWinProbability([20, 20], [3, 2])).toBe(1);
		expect(finalWinProbability([20, 20], [1, 2])).toBe(0);
	});

	test("points decide before the shootout", () => {
		expect(finalWinProbability([17, 20], [3, 0])).toBe(0);
	});
});
