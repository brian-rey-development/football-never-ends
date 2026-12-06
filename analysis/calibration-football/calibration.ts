import { logistic } from "@fne/kernel";
import { boundedLogit } from "@fne/football/sim";
import {
	buildTable,
	total,
	type Cell,
	type Counts,
	type Table,
} from "./counts.ts";

const MAX_SHIFT = 5;
const BISECTION_STEPS = 50;
const CALIBRATION_ROUNDS = 25;

const weightedShift = (
	items: readonly { rate: number; trials: number }[],
	hits: number,
) => {
	let low = -MAX_SHIFT;
	let high = MAX_SHIFT;
	for (let i = 0; i < BISECTION_STEPS; i += 1) {
		const mid = (low + high) / 2;
		const expected = items.reduce(
			(sum, x) => sum + x.trials * logistic(boundedLogit(x.rate) + mid),
			0,
		);
		if (expected < hits) {
			low = mid;
		} else {
			high = mid;
		}
	}
	return (low + high) / 2;
};

export type Slicing = { count: number; of: (cell: Cell) => number };

const byDimension = (shape: Cell, dimension: 0 | 1): Slicing => ({
	count: shape[dimension],
	of: (cell) => cell[dimension],
});

// The slices of the last two dimensions together, the [score][phase] marginal of a fourth-down table
export const lastPairSlicing = (shape: Cell): Slicing => ({
	count: shape[2] * shape[3],
	of: (cell) => cell[2] * shape[3] + cell[3],
});

const rateOf = (table: Table, cell: Cell) =>
	table[cell[0]]![cell[1]]![cell[2]]![cell[3]]!;

const sliceShifts = (table: Table, counts: Counts, slicing: Slicing) =>
	Array.from({ length: slicing.count }, (_, index) => {
		const members = [...counts.values()].filter(
			(x) => slicing.of(x.cell) === index,
		);
		const { hits, trials } = total(members);
		if (hits === 0 || hits === trials) {
			return 0;
		}
		const items = members.map((x) => ({
			rate: rateOf(table, x.cell),
			trials: x.trials,
		}));
		return weightedShift(items, hits);
	});

// Shifts whole distance slices and then whole zone slices in log-odds until the table's expected hits match the observed ones along both, which the parent blend alone leaves a few points off where the data is lopsided. Extra slicings are matched the same way, after the two dimensions in each round.
export const calibrateMarginals = (
	table: Table,
	counts: Counts,
	shape: Cell,
	extra: readonly Slicing[] = [],
) => {
	const slicings = [byDimension(shape, 0), byDimension(shape, 1), ...extra];
	let current = table;
	for (let round = 0; round < CALIBRATION_ROUNDS; round += 1) {
		for (const slicing of slicings) {
			const shifts = sliceShifts(current, counts, slicing);
			const base = current;
			current = buildTable(shape, (cell) =>
				logistic(boundedLogit(rateOf(base, cell)) + shifts[slicing.of(cell)]!),
			);
		}
	}
	return current;
};

// The table's expected hits over the observed trials of every slice along one dimension must match the observed hits (slices that never or always hit stay shrunk off 0 and 1 on purpose), which catches a parent that drifted away from the data
export const assertMarginalsMatch = ({
	table,
	counts,
	dimension,
	tolerance,
}: {
	table: Table;
	counts: Counts;
	dimension: 0 | 1;
	tolerance: number;
}) => {
	const slices = new Map<
		number,
		{ expected: number; hits: number; trials: number }
	>();
	for (const { cell, hits, trials } of counts.values()) {
		const [a, b, c, d] = cell;
		const rate = table[a]?.[b]?.[c]?.[d];
		if (rate === undefined) {
			throw new Error(`Cell ${cell.join("/")} is outside the table`);
		}
		const slice = slices.get(cell[dimension]) ?? {
			expected: 0,
			hits: 0,
			trials: 0,
		};
		slice.expected += rate * trials;
		slice.hits += hits;
		slice.trials += trials;
		slices.set(cell[dimension], slice);
	}
	for (const [index, slice] of slices) {
		if (slice.hits === 0 || slice.hits === slice.trials) {
			continue;
		}
		const gap = Math.abs(slice.expected - slice.hits) / slice.trials;
		if (gap > tolerance) {
			throw new Error(
				`Smoothed table expects ${slice.expected.toFixed(1)} hits against ${slice.hits} observed over ${slice.trials} trials along dimension ${dimension} slice ${index}`,
			);
		}
	}
};

// The log-odds shift that makes the expected number of hits equal the observed hits
export const solveShift = (expected: readonly number[], hits: number) => {
	const expectedHits = (shift: number) =>
		expected.reduce((sum, p) => sum + logistic(boundedLogit(p) + shift), 0);
	let low = -MAX_SHIFT;
	let high = MAX_SHIFT;
	for (let i = 0; i < BISECTION_STEPS; i += 1) {
		const mid = (low + high) / 2;
		if (expectedHits(mid) < hits) {
			low = mid;
		} else {
			high = mid;
		}
	}
	return (low + high) / 2;
};
