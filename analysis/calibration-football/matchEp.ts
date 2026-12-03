import { clamp } from "@fne/kernel";
import {
	END_OF_HALF_UPPER_SECONDS,
	FIELD_YARDS,
	TO_GO_BOUNDS,
	bucketOf,
	lookupSurface,
	type EpTable,
} from "@fne/football";
import type { MatchRow } from "./matchRows.ts";

const DOWN_COUNT = 4;
const MIN_WINDOW_COUNT = 80;
const RESIDUAL_BANDWIDTH = 3;
const RESIDUAL_PSEUDO_COUNT = 30;
const BANDWIDTHS = [1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 40];
const KERNEL_REACH = 2.5;
const DECIMALS = 3;

type Series = { count: number[]; sum: number[] };

const emptySeries = (): Series => ({
	count: new Array<number>(FIELD_YARDS).fill(0),
	sum: new Array<number>(FIELD_YARDS).fill(0),
});

const tally = (rows: readonly MatchRow[]): Series[][] => {
	const grid = Array.from({ length: DOWN_COUNT }, () =>
		Array.from({ length: TO_GO_BOUNDS.length }, emptySeries),
	);
	for (const row of rows) {
		const yards = clamp(Math.round(row.yardsToGoal), 1, FIELD_YARDS);
		const toGo = clamp(Math.round(row.toGo), 1, yards);
		const series = grid[row.down - 1]![bucketOf(TO_GO_BOUNDS, toGo)]!;
		series.count[yards - 1]! += 1;
		series.sum[yards - 1]! += row.nflEp;
	}
	return grid;
};

const kernelAt = (series: Series, at: number, bandwidth: number) => {
	let weight = 0;
	let total = 0;
	let count = 0;
	for (let i = 0; i < FIELD_YARDS; i += 1) {
		const distance = Math.abs(i - at);
		if (distance > KERNEL_REACH * bandwidth || series.count[i] === 0) {
			continue;
		}
		const w = Math.exp(-0.5 * (distance / bandwidth) ** 2) * series.count[i]!;
		weight += w;
		total += w * (series.sum[i]! / series.count[i]!);
		count += series.count[i]!;
	}
	return { weight, mean: weight === 0 ? 0 : total / weight, count };
};

type Smoothed = { values: number[]; weights: number[] };

// Each yardline takes the narrowest Gaussian window that holds enough plays, so dense midfield cells stay sharp and sparse red zone cells borrow from their neighbours
const smoothSeries = (series: Series): Smoothed => {
	const values: number[] = [];
	const weights: number[] = [];
	for (let at = 0; at < FIELD_YARDS; at += 1) {
		const bandwidth =
			BANDWIDTHS.find(
				(width) => kernelAt(series, at, width).count >= MIN_WINDOW_COUNT,
			) ?? BANDWIDTHS.at(-1)!;
		const { mean, count } = kernelAt(series, at, bandwidth);
		values.push(mean);
		weights.push(count);
	}
	return { values, weights };
};

type Block = { value: number; weight: number; size: number };

// Pool adjacent violators, so EP never rises as the offense moves farther from the goal line
export const nonIncreasing = (
	values: readonly number[],
	weights: readonly number[],
): number[] => {
	const blocks: Block[] = [];
	values.forEach((value, i) => {
		blocks.push({ value, weight: Math.max(weights[i]!, 1), size: 1 });
		while (blocks.length > 1 && blocks.at(-2)!.value < blocks.at(-1)!.value) {
			const last = blocks.pop()!;
			const prev = blocks.pop()!;
			const weight = prev.weight + last.weight;
			blocks.push({
				value: (prev.value * prev.weight + last.value * last.weight) / weight,
				weight,
				size: prev.size + last.size,
			});
		}
	});
	return blocks.flatMap((b) => new Array<number>(b.size).fill(b.value));
};

const sumSeries = (all: readonly Series[]): Series => {
	const merged = emptySeries();
	for (const series of all) {
		series.count.forEach((c, i) => {
			merged.count[i]! += c;
			merged.sum[i]! += series.sum[i]!;
		});
	}
	return merged;
};

// How far a bucket sits from the (down, yard line) surface, as a Gaussian average of its plays' residuals, shrunk to zero where the bucket has few plays. A series that is nearly empty then falls back to the surface instead of to a far-off yard line
const residualAt = (series: Series, base: readonly number[], at: number) => {
	let weight = 0;
	let total = 0;
	for (let i = 0; i < FIELD_YARDS; i += 1) {
		const distance = Math.abs(i - at);
		if (distance > KERNEL_REACH * RESIDUAL_BANDWIDTH || series.count[i] === 0) {
			continue;
		}
		const w = Math.exp(-0.5 * (distance / RESIDUAL_BANDWIDTH) ** 2);
		weight += w * series.count[i]!;
		total += w * (series.sum[i]! - series.count[i]! * base[i]!);
	}
	return total / (weight + RESIDUAL_PSEUDO_COUNT);
};

const round = (value: number) => Number(value.toFixed(DECIMALS));

// adjustment is the largest change the monotone step made to a cell that a real situation can reach, in points
export type EpFit = { table: EpTable; adjustment: number };

const reachable = (bucket: number, yardIndex: number) =>
	yardIndex + 1 >= TO_GO_BOUNDS[bucket]!;

const fitBucket = (series: Series, base: Smoothed) => {
	const values = base.values.map(
		(v, at) => v + residualAt(series, base.values, at),
	);
	return { values, monotone: nonIncreasing(values, base.weights) };
};

const reachableChange = (
	bucket: number,
	values: readonly number[],
	monotone: readonly number[],
) =>
	Math.max(
		...values.map((v, i) =>
			reachable(bucket, i) ? Math.abs(v - monotone[i]!) : 0,
		),
	);

export const fitExpectedPoints = (rows: readonly MatchRow[]): EpFit => {
	let adjustment = 0;
	const table = tally(rows).map((buckets) => {
		const base = smoothSeries(sumSeries(buckets));
		return buckets.map((series, bucket) => {
			const { values, monotone } = fitBucket(series, base);
			adjustment = Math.max(
				adjustment,
				reachableChange(bucket, values, monotone),
			);
			return monotone.map(round);
		});
	});
	return { table, adjustment };
};

// How far the nflverse ep of a late play sits from the clock-free surface at its own down, distance and yard line, by down and yard line
const lateResiduals = (
	rows: readonly MatchRow[],
	surface: EpTable,
): Series[] => {
	const byDown = Array.from({ length: DOWN_COUNT }, emptySeries);
	for (const row of rows) {
		const yards = clamp(Math.round(row.yardsToGoal), 1, FIELD_YARDS);
		const series = byDown[row.down - 1]!;
		series.count[yards - 1]! += 1;
		series.sum[yards - 1]! += row.nflEp - lookupSurface(surface, row);
	}
	return byDown;
};

const monotoneChange = (
	surface: EpTable,
	table: readonly (readonly (readonly number[])[])[],
) => {
	let change = 0;
	surface.forEach((buckets, down) =>
		buckets.forEach((series, bucket) =>
			series.forEach((v, i) => {
				if (reachable(bucket, i)) {
					change = Math.max(change, Math.abs(v - table[down]![bucket]![i]!));
				}
			}),
		),
	);
	return change;
};

const lateTable = (rows: readonly MatchRow[], surface: EpTable) => {
	const shifts = lateResiduals(rows, surface).map(
		(s) => smoothSeries(s).values,
	);
	const raw = surface.map((buckets, down) =>
		buckets.map((series) => series.map((v, i) => v + shifts[down]![i]!)),
	);
	const flat = new Array<number>(FIELD_YARDS).fill(1);
	const table = raw.map((buckets) =>
		buckets.map((series) => nonIncreasing(series, flat).map(round)),
	);
	return { table, change: monotoneChange(raw, table) };
};

const inBand = (row: MatchRow, band: number) => {
	const upper = END_OF_HALF_UPPER_SECONDS[band]!;
	const lower = band === 0 ? -1 : END_OF_HALF_UPPER_SECONDS[band - 1]!;
	return row.halfSecondsLeft > lower && row.halfSecondsLeft <= upper;
};

export type EndOfHalfFit = { tables: EpTable[]; adjustment: number };

// One table per band of half seconds left, each the surface plus a shift by down that is smoothed along the yard line, then forced to fall away from the goal line again because the shifts differ by yard line
export const fitEndOfHalf = (
	rows: readonly MatchRow[],
	surface: EpTable,
): EndOfHalfFit => {
	const fits = END_OF_HALF_UPPER_SECONDS.map((_, band) =>
		lateTable(
			rows.filter((row) => inBand(row, band)),
			surface,
		),
	);
	return {
		tables: fits.map((f) => f.table),
		adjustment: Math.max(...fits.map((f) => f.change)),
	};
};
