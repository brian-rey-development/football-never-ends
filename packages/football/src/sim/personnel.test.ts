import { assert, test } from "vitest";
import { formations } from "./formations.ts";
import { personnelOf } from "./personnel.ts";
import type { PlayersOnField } from "./types.ts";

const onField = (counts: Record<string, number | undefined>): PlayersOnField =>
	Object.fromEntries(
		Object.entries(counts).map(([pos, n]) => [
			pos,
			Array.from({ length: n ?? 0 }, () => ({})),
		]),
	) as unknown as PlayersOnField;

test("names every normal formation by its back and tight end counts and its front seven and backfield", () => {
	const names = formations.normal.map((f) =>
		personnelOf(onField(f.off), onField(f.def)),
	);
	assert.deepStrictEqual(names, [
		{ off: "11", def: "4-2-5" },
		{ off: "21", def: "3-4-4" },
		{ off: "22", def: "4-3-4" },
	]);
});

test("a position that is not on the field counts as none", () => {
	assert.deepStrictEqual(personnelOf({}, {}), { off: "00", def: "0-0-0" });
});
