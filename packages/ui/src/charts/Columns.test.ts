import { assert, test } from "vitest";
import { labelRowOf, labelSlotOf } from "./Columns.tsx";

const rowsOf = (count: number, slot: number, rows: number) =>
	Array.from({ length: count }, (_, i) => labelRowOf(i, slot, rows));

test("wide slots print every label on the one row", () => {
	assert.deepEqual(rowsOf(4, 60, 1), [0, 0, 0, 0]);
});

test("narrow slots on one row skip labels, so neighbors never overlap", () => {
	assert.deepEqual(rowsOf(4, 20, 1), [0, undefined, 0, undefined]);
});

test("two rows print every label of slots too narrow for one row, alternating rows", () => {
	assert.deepEqual(rowsOf(4, 20, 2), [0, 1, 0, 1]);
});

test("two rows still skip labels when a slot is too narrow for both", () => {
	assert.deepEqual(rowsOf(6, 8, 2), [
		0,
		undefined,
		undefined,
		1,
		undefined,
		undefined,
	]);
});

test("slots wide enough for one row keep one row, even when two are allowed", () => {
	assert.deepEqual(rowsOf(4, 60, 2), [0, 0, 0, 0]);
});

test("a label needs a wider slot the longer the longest name is", () => {
	const short = labelSlotOf(["MD", "OU"]);
	const long = labelSlotOf(["MD", "TULSA"]);
	assert.isAbove(long, short);
	assert.deepEqual(
		[0, 1, 2, 3].map((i) => labelRowOf(i, short, 2, long)),
		[0, 1, 0, 1],
	);
});
