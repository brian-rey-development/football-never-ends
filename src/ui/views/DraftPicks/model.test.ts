import { describe, expect, test } from "vitest";
import { draftYears, type DraftPickRow } from "./model.ts";

const pick = (
	season: number,
	round: number,
	pick: number,
	projectedPick?: number,
) =>
	({
		dpid: season * 100 + round * 10 + pick,
		season,
		round,
		pick,
		projectedPick,
	}) as DraftPickRow;

describe("draft years", () => {
	test("groups picks by draft and round, with traded away picks kept in their cell", () => {
		const years = draftYears(
			[pick(2027, 1, 0, 20), pick(2026, 1, 5), pick(2026, 1, 0, 3)],
			[pick(2026, 2, 0, 9)],
		);
		expect(years.map((y) => y.season)).toEqual([2026, 2027]);
		expect(years[0]!.rounds).toHaveLength(2);
		expect(
			years[0]!.rounds[0]!.map((h) => h.dp.pick || h.dp.projectedPick),
		).toEqual([3, 5]);
		expect(years[0]!.rounds[1]![0]!.held).toBe(false);
		expect(years.map((y) => y.upcoming)).toEqual([true, false]);
	});
});
