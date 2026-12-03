import { describe, expect, test } from "vitest";
import {
	addEntries,
	addTier,
	assignTier,
	differenceOf,
	dropFromPool,
	dropOf,
	moveEntry,
	removeEntry,
	removeTier,
	setTag,
	type BoardState,
} from "./model.ts";

const board = (): BoardState => ({
	tiers: [
		{ id: 0, name: "" },
		{ id: 1, name: "Late" },
		{ id: 2, name: "" },
	],
	entries: [
		{ pid: 10, tier: 0 },
		{ pid: 11, tier: 0 },
		{ pid: 12, tier: 1 },
		{ pid: 13, tier: 2, tag: "avoid" },
	],
});

const pids = (state: BoardState) => state.entries.map((e) => e.pid);

describe("moveEntry", () => {
	test("onto a row of another tier takes that tier and place", () => {
		const next = moveEntry(board(), 10, { kind: "entry", pid: 12 });
		expect(pids(next)).toEqual([11, 12, 10, 13]);
		expect(next.entries.find((e) => e.pid === 10)?.tier).toBe(1);
	});

	test("onto a tier header puts the player at the top of that tier", () => {
		const next = moveEntry(board(), 13, { kind: "tier", tier: 1 });
		expect(pids(next)).toEqual([10, 11, 13, 12]);
		expect(next.entries.find((e) => e.pid === 13)?.tier).toBe(1);
	});

	test("onto an empty tier keeps the list in tier order", () => {
		const state = removeEntry(board(), 13);
		const next = moveEntry(state, 10, { kind: "tier", tier: 2 });
		expect(pids(next)).toEqual([11, 12, 10]);
	});
});

describe("tiers", () => {
	test("removing a tier sends its players up, or down from the first tier", () => {
		expect(removeTier(board(), 1).entries.find((e) => e.pid === 12)?.tier).toBe(
			0,
		);
		const first = removeTier(board(), 0);
		expect(first.entries.find((e) => e.pid === 10)?.tier).toBe(1);
		expect(pids(first)).toEqual([10, 11, 12, 13]);
	});

	test("the last tier cannot be removed", () => {
		const single: BoardState = { tiers: [{ id: 5, name: "" }], entries: [] };
		expect(removeTier(single, 5)).toBe(single);
	});

	test("a new tier gets a fresh id", () => {
		expect(addTier(board()).tiers.map((t) => t.id)).toEqual([0, 1, 2, 3]);
	});
});

describe("entries", () => {
	test("a new player joins the last tier in use", () => {
		const next = addEntries(removeEntry(board(), 13), [99]);
		expect(next.entries.at(-1)).toEqual({ pid: 99, tier: 1 });
	});

	test("clearing a tag drops the key", () => {
		const next = setTag(board(), 13, undefined);
		expect(next.entries.at(-1)).toEqual({ pid: 13, tier: 2 });
	});
});

describe("pool and tier picks", () => {
	test("several players join in the order they were picked, skipping one already ranked", () => {
		const next = addEntries(board(), [20, 10, 21]);
		expect(pids(next)).toEqual([10, 11, 12, 13, 20, 21]);
	});

	test("a player dropped from the pool lands on the row he is dropped on", () => {
		const next = dropFromPool(board(), 30, { kind: "entry", pid: 11 });
		expect(pids(next)).toEqual([10, 30, 11, 12, 13]);
		expect(next.entries[1]?.tier).toBe(0);
	});

	test("the empty row of a tier is a drop target for that tier", () => {
		expect(dropOf("tierEnd:2")).toEqual({ kind: "tier", tier: 2 });
		expect(dropOf("tier:1")).toEqual({ kind: "tier", tier: 1 });
		expect(dropOf("12")).toEqual({ kind: "entry", pid: 12 });
	});

	test("picking a tier puts the player at its end, and keeps his tag", () => {
		const next = assignTier(board(), 13, 0);
		expect(pids(next)).toEqual([10, 11, 13, 12]);
		expect(next.entries[2]).toEqual({ pid: 13, tier: 0, tag: "avoid" });
		expect(pids(assignTier(board(), 40, 1))).toEqual([10, 11, 12, 40, 13]);
	});

	test("ranking a player above the public order is a positive difference", () => {
		expect(differenceOf(2, 3)).toBe(1);
		expect(differenceOf(4, 2)).toBe(-2);
	});
});
