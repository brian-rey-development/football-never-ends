import { assert, describe, test } from "vitest";
import { sortRows } from "@fne/ui";
import { rangeMid, summaryFacts, type Injured } from "./model.ts";

const injured = (over: Partial<Injured> & { tid: number; games: number }) =>
	({
		pid: over.games,
		firstName: "Sam",
		lastName: `Player${over.games}`,
		type: "Sprained Ankle",
		playingThrough: false,
		ratings: { ovr: 60, pot: undefined },
		stats: { tid: over.tid, abbrev: "ABC" },
		...over,
	}) as unknown as Injured;

describe("injuries model", () => {
	const list = [
		injured({ tid: 1, games: 3, playingThrough: true }),
		injured({ tid: 2, games: 9 }),
		injured({ tid: 1, games: 2 }),
	];

	test("right now names the user's players out with the games still to miss, the longest absence and who plays through it", () => {
		const [own, longest, through] = summaryFacts(list, "current", 1);
		assert.strictEqual(own!.value, "2 out, 5 games still to miss");
		assert.strictEqual(longest!.value, "9 games, Sam Player9, Sprained Ankle");
		assert.strictEqual(through!.value, 1);
	});

	test("a past season totals the games lost", () => {
		const [own, lost] = summaryFacts(list, 2025, 3);
		assert.strictEqual(own!.value, "Healthy");
		assert.strictEqual(lost!.value, 14);
	});

	test("ability sorts by the scouted range, unknown last in both directions", () => {
		const range = (lo: number, hi: number) =>
			({ ovrRange: [lo, hi] }) as unknown as Injured["ratings"];
		const rows = [
			injured({ tid: 1, games: 1 }),
			injured({ tid: 1, games: 2, ratings: range(65, 75) }),
			injured({ tid: 1, games: 3, ratings: range(45, 55) }),
		];
		const ability = (p: Injured) => rangeMid(p.ratings.ovrRange);
		const desc = sortRows(rows, { key: "ovr", dir: "desc" }, ability);
		const asc = sortRows(rows, { key: "ovr", dir: "asc" }, ability);
		assert.deepEqual(
			desc.map((p) => p.games),
			[2, 3, 1],
		);
		assert.deepEqual(
			asc.map((p) => p.games),
			[3, 2, 1],
		);
	});
});
