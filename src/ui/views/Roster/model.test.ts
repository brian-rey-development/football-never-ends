import { assert, describe, test } from "vitest";
import type { RosterPlayer } from "@fne/football";
import { ALL_POSITIONS, visibleRows } from "./model.ts";

const player = (pid: number, pos: string, name: string, est: number) =>
	({ pid, pos, name, ovr: { est, lo: est - 5, hi: est + 5 } }) as RosterPlayer;

const PLAYERS = [
	player(1, "RB", "Ray", 60),
	player(2, "QB", "Quin", 50),
	player(3, "QB", "Abe", 70),
	player(4, "RB", "Bea", 40),
];

const byOvr = (p: RosterPlayer) => p.ovr.est;
const DESC = { key: "ovr", dir: "desc" } as const;

describe("visibleRows", () => {
	test("grouped rows keep position order and sort inside each group", () => {
		const rows = visibleRows(
			PLAYERS,
			{ pos: ALL_POSITIONS, query: "" },
			DESC,
			byOvr,
			true,
		);
		assert.deepEqual(
			rows.map((p) => p.pid),
			[3, 2, 1, 4],
		);
	});

	test("one list sorts across positions", () => {
		const rows = visibleRows(
			PLAYERS,
			{ pos: ALL_POSITIONS, query: "" },
			DESC,
			byOvr,
			false,
		);
		assert.deepEqual(
			rows.map((p) => p.pid),
			[3, 1, 2, 4],
		);
	});

	test("position and name filters combine, ignoring case and spaces", () => {
		const rows = visibleRows(
			PLAYERS,
			{ pos: "QB", query: " ab " },
			DESC,
			byOvr,
			true,
		);
		assert.deepEqual(
			rows.map((p) => p.pid),
			[3],
		);
	});
});
