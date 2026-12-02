import { describe, expect, test } from "vitest";
import {
	mean,
	meanOr,
	median,
	medianOr,
	midRankLookup,
	midRankPercent,
	percentileRank,
	populationSd,
	populationVariance,
	quantileSorted,
	sampleSd,
	sum,
} from "./stats.ts";

describe("sum", () => {
	test("adds in order and gives 0 for nothing", () => {
		expect(sum([1, 2, 3.5])).toBe(6.5);
		expect(sum([])).toBe(0);
		expect(sum([-2, 2])).toBe(0);
	});
});

describe("mean", () => {
	test("averages", () => {
		expect(mean([1, 2, 3, 4])).toBe(2.5);
		expect(mean([7])).toBe(7);
	});

	test("is undefined for nothing, never NaN", () => {
		expect(mean([])).toBeUndefined();
	});
});

describe("meanOr and medianOr", () => {
	test("give the statistic when there are values", () => {
		expect(meanOr([1, 2, 3, 4], 9)).toBe(2.5);
		expect(medianOr([4, 1, 3], 9)).toBe(3);
	});

	test("give the fallback for nothing, NaN included", () => {
		expect(meanOr([], 0)).toBe(0);
		expect(medianOr([], 1)).toBe(1);
		expect(meanOr([], Number.NaN)).toBeNaN();
	});
});

describe("median", () => {
	test("takes the middle of an odd count", () => {
		expect(median([3, 1, 2])).toBe(2);
		expect(median([5])).toBe(5);
	});

	test("averages the middle two of an even count", () => {
		expect(median([4, 1, 3, 2])).toBe(2.5);
		expect(median([1, 1])).toBe(1);
	});

	test("does not reorder its input", () => {
		const values = [3, 1, 2];
		median(values);
		expect(values).toEqual([3, 1, 2]);
	});

	test("is undefined for nothing", () => {
		expect(median([])).toBeUndefined();
	});
});

describe("quantileSorted", () => {
	const values = [10, 20, 30, 40];

	test("hits the ends at 0 and 1", () => {
		expect(quantileSorted(values, 0)).toBe(10);
		expect(quantileSorted(values, 1)).toBe(40);
	});

	test("interpolates linearly between the nearest ranks", () => {
		expect(quantileSorted(values, 0.5)).toBe(25);
		expect(quantileSorted(values, 1 / 3)).toBeCloseTo(20, 10);
		expect(quantileSorted(values, 0.25)).toBe(17.5);
	});

	test("clamps q into 0..1", () => {
		expect(quantileSorted(values, -1)).toBe(10);
		expect(quantileSorted(values, 2)).toBe(40);
	});

	test("is the single value for one value and undefined for none", () => {
		expect(quantileSorted([9], 0.3)).toBe(9);
		expect(quantileSorted([], 0.5)).toBeUndefined();
	});

	test("interpolates a pair of decimals", () => {
		expect(quantileSorted([0.1, 0.2], 0.5)).toBe(0.15000000000000002);
	});
});

describe("variance and standard deviation", () => {
	const values = [2, 4, 4, 4, 5, 5, 7, 9];

	test("population divides by n", () => {
		expect(populationVariance(values)).toBe(4);
		expect(populationSd(values)).toBe(2);
	});

	test("sample divides by n - 1", () => {
		expect(sampleSd(values)).toBeCloseTo(Math.sqrt(32 / 7), 12);
	});

	test("a single value has no sample spread but a population spread of 0", () => {
		expect(populationSd([5])).toBe(0);
		expect(sampleSd([5])).toBeUndefined();
	});

	test("nothing has no spread of either kind", () => {
		expect(populationVariance([])).toBeUndefined();
		expect(populationSd([])).toBeUndefined();
		expect(sampleSd([])).toBeUndefined();
	});

	test("equal values have no spread", () => {
		expect(populationSd([3, 3, 3])).toBe(0);
		expect(sampleSd([3, 3, 3])).toBe(0);
	});
});

describe("midRankPercent", () => {
	test("counts the values below plus half of the ties", () => {
		expect(midRankPercent(3, [1, 2, 3, 4, 5])).toBe(50);
		expect(midRankPercent(5, [1, 2, 3, 4, 5])).toBe(90);
		expect(midRankPercent(1, [1, 2, 3, 4, 5])).toBe(10);
		expect(midRankPercent(2, [2, 2, 2, 2])).toBe(50);
		expect(midRankPercent(2, [1, 2, 2, 3])).toBe(50);
	});

	test("places a value that is not in the population by what lies below", () => {
		expect(midRankPercent(0, [1, 2, 3])).toBe(0);
		expect(midRankPercent(10, [1, 2, 3])).toBe(100);
		expect(midRankPercent(2.5, [1, 2, 3, 4])).toBe(50);
	});

	test("flips the direction when lower is better", () => {
		expect(midRankPercent(1, [1, 2, 3, 4, 5], { lowerIsBetter: true })).toBe(
			90,
		);
		expect(midRankPercent(5, [1, 2, 3, 4, 5], { lowerIsBetter: true })).toBe(
			10,
		);
		expect(midRankPercent(3, [1, 2, 3, 4, 5], { lowerIsBetter: true })).toBe(
			50,
		);
	});

	test("one value alone sits in the middle", () => {
		expect(midRankPercent(7, [7])).toBe(50);
	});

	test("is undefined for an empty population and for NaN", () => {
		expect(midRankPercent(1, [])).toBeUndefined();
		expect(midRankPercent(Number.NaN, [1, 2])).toBeUndefined();
	});
});

describe("percentileRank", () => {
	test("rounds the mid-rank percent to a whole number", () => {
		expect(percentileRank(2, [1, 2, 3])).toBe(50);
		expect(percentileRank(1, [1, 2, 3])).toBe(17);
		expect(percentileRank(3, [1, 2, 3])).toBe(83);
	});

	test("never reaches 0 or 100", () => {
		const hundredTwenty = Array.from({ length: 120 }, (_, i) => i + 1);
		expect(percentileRank(1, hundredTwenty)).toBe(1);
		expect(percentileRank(120, hundredTwenty)).toBe(99);
		expect(percentileRank(-5, [1, 2, 3])).toBe(1);
		expect(percentileRank(99, [1, 2, 3])).toBe(99);
	});

	test("rates one value alone at 50", () => {
		expect(percentileRank(4, [4])).toBe(50);
	});

	test("honors lowerIsBetter", () => {
		expect(percentileRank(1, [1, 2, 3], { lowerIsBetter: true })).toBe(83);
		expect(percentileRank(3, [1, 2, 3], { lowerIsBetter: true })).toBe(17);
	});

	test("is undefined for an empty population", () => {
		expect(percentileRank(1, [])).toBeUndefined();
	});

	test("puts every tied value at the same rank", () => {
		const population = [5, 5, 5, 5];
		expect(percentileRank(5, population)).toBe(50);
	});
});

describe("midRankLookup", () => {
	test("gives each distinct value its mid-rank percent", () => {
		const lookup = midRankLookup([3, 1, 2, 2]);
		expect(lookup.get(1)).toBe(12.5);
		expect(lookup.get(2)).toBe(50);
		expect(lookup.get(3)).toBe(87.5);
		expect(lookup.size).toBe(3);
	});

	test("agrees with midRankPercent for every value", () => {
		const population = [4, 8, 8, 15, 16, 23, 23, 23, 42];
		const lookup = midRankLookup(population);
		for (const value of population) {
			expect(lookup.get(value)).toBe(midRankPercent(value, population));
		}
	});

	test("is empty for nothing", () => {
		expect(midRankLookup([]).size).toBe(0);
	});
});
