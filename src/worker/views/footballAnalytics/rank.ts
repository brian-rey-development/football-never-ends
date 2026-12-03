import { percentileRank, medianOr } from "@fne/kernel";
import type { Ranked } from "@fne/football";

export const rankAmong = (
	value: number,
	values: number[],
	lowerIsBetter: boolean,
): Ranked => ({
	value,
	rank:
		1 + values.filter((v) => (lowerIsBetter ? v < value : v > value)).length,
	percentile: percentileRank(value, values, { lowerIsBetter }) ?? Number.NaN,
	median: medianOr(values, 0),
});
