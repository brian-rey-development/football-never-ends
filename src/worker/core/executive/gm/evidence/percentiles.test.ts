import { assert, describe, test } from "vitest";
import { withLeaguePercentiles } from "./percentiles.ts";
import type { EvidenceMetric } from "../../../../../common/executiveEvidenceTypes.ts";

const metric = (value: number | null): EvidenceMetric => ({
	key: "capRoom",
	value,
	base: 1,
});

const percentileOf = (
	result: ReturnType<typeof withLeaguePercentiles>,
	tid: number,
): number | null => {
	const metrics = result.get(tid);
	if (!metrics?.[0]) {
		throw new Error(`missing team ${tid}`);
	}
	return metrics[0].percentile;
};

describe("withLeaguePercentiles", () => {
	test("percentiles use midranks and skip nulls", () => {
		const result = withLeaguePercentiles(
			new Map([
				[1, [metric(1)]],
				[2, [metric(2)]],
				[3, [metric(null)]],
			]),
		);
		assert.strictEqual(percentileOf(result, 1), 25);
		assert.strictEqual(percentileOf(result, 2), 75);
		assert.strictEqual(percentileOf(result, 3), null);
	});

	test("ties share a midrank", () => {
		const result = withLeaguePercentiles(
			new Map([
				[1, [metric(5)]],
				[2, [metric(5)]],
			]),
		);
		assert.strictEqual(percentileOf(result, 1), 50);
		assert.strictEqual(percentileOf(result, 2), 50);
	});

	test("keeps value and base and ranks each key separately", () => {
		const other: EvidenceMetric = { key: "commitNext3", value: 9, base: 3 };
		const result = withLeaguePercentiles(
			new Map([
				[1, [metric(1), other]],
				[2, [metric(2), { ...other, value: 1 }]],
			]),
		);
		const first = result.get(1);
		assert.strictEqual(first?.[0]?.percentile, 25);
		assert.strictEqual(first?.[1]?.percentile, 75);
		assert.strictEqual(first?.[1]?.base, 3);
		assert.strictEqual(first?.[1]?.value, 9);
	});

	test("each metric carries the league median of the values that exist", () => {
		const medianOf = (values: (number | null)[]) =>
			withLeaguePercentiles(
				new Map(values.map((value, i) => [i, [metric(value)]] as const)),
			).get(0)![0]!.median;
		assert.strictEqual(medianOf([1, 9, 5]), 5);
		assert.strictEqual(medianOf([1, 2, 3, 10]), 2.5);
		assert.strictEqual(medianOf([4, null, 8, null, 6]), 6);
		assert.isNull(medianOf([null, null]));
	});

	test("the median is the same for every team, and keys have their own", () => {
		const other: EvidenceMetric = { key: "commitNext3", value: 7, base: 3 };
		const result = withLeaguePercentiles(
			new Map([
				[1, [metric(1), other]],
				[2, [metric(3), { ...other, value: 9 }]],
			]),
		);
		assert.strictEqual(result.get(1)![0]!.median, 2);
		assert.strictEqual(result.get(2)![0]!.median, 2);
		assert.strictEqual(result.get(1)![1]!.median, 8);
	});

	test("ranks count from the highest value, ties share a rank, and the league values come sorted", () => {
		const result = withLeaguePercentiles(
			new Map([
				[1, [metric(9)]],
				[2, [metric(4)]],
				[3, [metric(9)]],
				[4, [metric(null)]],
			]),
		);
		const first = (tid: number) => result.get(tid)![0]!;
		assert.strictEqual(first(1).rank, 1);
		assert.strictEqual(first(3).rank, 1);
		assert.strictEqual(first(2).rank, 3);
		assert.strictEqual(first(4).rank, null);
		assert.deepStrictEqual(first(2).league, [4, 9, 9]);
	});
});
