import { assert, describe, test } from "vitest";
import {
	slotRows,
	figuresOf,
	factsOf,
	type SummaryView,
	type TeamAward,
	notableFirst,
} from "./model.ts";

const player = (pid: number, pos: string) => ({
	pid,
	name: `P${pid}`,
	pos,
	stats: { tid: 0, abbrev: "ATL" },
});

describe("season summary model", () => {
	test("all-league teams line up by slot, with a missing pick left empty", () => {
		const award = {
			name: "All-League",
			winner: [
				[player(1, "QB"), player(2, "RB")],
				[player(3, "QB"), { pos: "RB" }],
			],
		} as unknown as TeamAward;
		const rows = slotRows(award);
		assert.deepEqual(
			rows.map((r) => r.pos),
			["QB", "RB"],
		);
		assert.strictEqual(rows[0]!.picks[1]!.pid, 3);
		assert.isUndefined(rows[1]!.picks[1]);
	});

	test("the figures lead with the champion and skip what a season lacks", () => {
		const view = {
			champ: undefined,
			runnerUp: undefined,
			finalsScore: undefined,
			retiredPlayers: [],
			awards: { bestRecordConfs: new Map(), individualAwards: [] },
		} as unknown as SummaryView;
		const figures = figuresOf(view);
		assert.deepEqual(
			figures.map((f) => f.label),
			["Champion"],
		);
		assert.strictEqual(figures[0]!.value, "None");
		assert.deepEqual(
			factsOf(view).map((f) => f.label),
			["Retired"],
		);
	});
});

describe("retired players", () => {
	test("hall of famers lead, then career value", () => {
		const retired = [
			{ pid: 1, hof: false, stat: 10 },
			{ pid: 2, hof: true, stat: 2 },
			{ pid: 3, hof: false, stat: 40 },
			{ pid: 4, hof: false, stat: undefined },
		];
		const sorted = notableFirst({
			retiredPlayers: retired,
		} as unknown as Parameters<typeof notableFirst>[0]);
		assert.deepEqual(
			sorted.map((p) => p.pid),
			[2, 3, 1, 4],
		);
	});
});
