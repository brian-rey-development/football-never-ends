import { expect, test } from "vitest";
import { toResult, type Snap } from "./result.ts";

const PLAYERS = 22;
const VALUES = 7;
const FAR = 40;

const side = (from: number) =>
	Array.from({ length: 11 }, (_, i) => ({ id: from + i }));

// A run stopped by defender 100, with the others far away unless placed beside him
const run = (beside: Record<number, number>, tacklers = [100]) => {
	const f = new Float32Array(PLAYERS * VALUES);
	for (let i = 0; i < PLAYERS; i++) {
		f[i * VALUES] = FAR + i * 3;
	}
	for (const [slot, yards] of Object.entries(beside)) {
		f[(11 + Number(slot)) * VALUES] = FAR + 11 * 3 + yards;
	}
	return {
		input: { field: { scrimmage: 25, down: 1, toGo: 10 } },
		offense: side(0),
		defense: side(100),
		outcome: {
			kind: "run",
			end: "tackle",
			yards: 3,
			lateral: 0,
			carrier: 1,
			tacklers,
			blocks: [],
			frames: [{ f }],
		},
	} as unknown as Snap;
};

const tacklersOf = (snap: Snap) => {
	const result = toResult(snap);
	return result.kind === "run" ? result.tacklers.map((p) => p.id) : [];
};

test("credits the closest teammate on top of the tackle with an assist", () => {
	expect(tacklersOf(run({ 3: 1.2, 5: 0.6 }))).toEqual([100, 105]);
});

test("leaves a tackle made alone to one defender", () => {
	expect(tacklersOf(run({ 3: 4 }))).toEqual([100]);
});

test("credits nobody when nobody made the tackle", () => {
	expect(tacklersOf(run({ 3: 0.5 }, []))).toEqual([]);
});

test("never gives an assist to the side that did not tackle", () => {
	const snap = run({ 0: 0.5 }, [10]);
	snap.outcome.frames[0]!.f[10 * VALUES] = FAR + 11 * 3;
	expect(tacklersOf(snap)).toEqual([10]);
});
