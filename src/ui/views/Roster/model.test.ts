import { assert, describe, test } from "vitest";
import type { RosterPlayer } from "@fne/football";
import { ALL_POSITIONS, filterRows, inPositionOrder } from "./model.ts";

const player = (pid: number, pos: string, name: string) =>
	({ pid, pos, name }) as RosterPlayer;

const PLAYERS = [
	player(1, "RB", "Ray"),
	player(2, "QB", "Quin"),
	player(3, "QB", "Abe"),
	player(4, "RB", "Bea"),
];

const ids = (rows: RosterPlayer[]) => rows.map((p) => p.pid);

describe("inPositionOrder", () => {
	test("positions follow the depth chart order and keep the order inside a group", () => {
		assert.deepEqual(ids(inPositionOrder(PLAYERS)), [2, 3, 1, 4]);
	});
});

describe("filterRows", () => {
	test("a position keeps only that position", () => {
		assert.deepEqual(
			ids(filterRows(PLAYERS, { pos: "QB", query: "" })),
			[2, 3],
		);
	});

	test("position and name filters combine, ignoring case and spaces", () => {
		assert.deepEqual(
			ids(filterRows(PLAYERS, { pos: "QB", query: " ab " })),
			[3],
		);
	});

	test("all positions keeps everyone", () => {
		assert.equal(
			filterRows(PLAYERS, { pos: ALL_POSITIONS, query: "" }).length,
			4,
		);
	});
});
