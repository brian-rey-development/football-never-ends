import { logistic } from "@fne/kernel";
import { boundedLogit } from "@fne/football/sim";
import { calibrateMarginals, lastPairSlicing } from "./calibration.ts";
import {
	buildTable,
	total,
	type Cell,
	type Counts,
	type Table,
	type Tally,
} from "./counts.ts";

const marginal = (counts: Counts, matches: (cell: Cell) => boolean) =>
	total([...counts.values()].filter((t) => matches(t.cell)));

const rateOf = (tally: Tally, label: string, fallback: number | undefined) => {
	if (tally.trials > 0) {
		return tally.hits / tally.trials;
	}
	if (fallback === undefined) {
		throw new Error(`No observations for ${label}`);
	}
	return fallback;
};

// A marginal from a handful of observations is pulled toward the overall rate before it is combined, otherwise one lucky cell pair would swing its whole parent
const shrunkRate = (tally: Tally, overall: number, pseudoCount: number) =>
	tally.trials + pseudoCount === 0
		? overall
		: (tally.hits + pseudoCount * overall) / (tally.trials + pseudoCount);

export type SmoothOptions = {
	counts: Counts;
	shape: Cell;
	pseudoCount: number;
	marginalPseudoCount: number;
	calibrate: boolean;
	decimals: number;
	allowEmptyMarginals: boolean;
	pairShrinksTowardSecond?: boolean;
	calibrateLastPair?: boolean;
};

const shrinker =
	({ counts, marginalPseudoCount, allowEmptyMarginals }: SmoothOptions) =>
	(matches: (cell: Cell) => boolean, label: string, target: number) => {
		const tally = marginal(counts, matches);
		if (tally.trials === 0 && !allowEmptyMarginals) {
			throw new Error(`No observations for ${label}`);
		}
		return shrunkRate(tally, target, marginalPseudoCount);
	};

// With pairShrinksTowardSecond a thin pair of the first two dimensions shrinks toward its own slice of the second dimension instead of the overall rate, for a table whose second dimension decides most of the outcome, so a pair that never saw one outcome keeps it as rare as its slice does
const pairRate = (options: SmoothOptions, [a, b]: Cell, overall: number) => {
	const shrink = shrinker(options);
	const target = options.pairShrinksTowardSecond
		? shrink((x) => x[1] === b, `cells */${b}`, overall)
		: overall;
	return shrink((x) => x[0] === a && x[1] === b, `cells ${a}/${b}`, target);
};

const smoothedRate = (options: SmoothOptions, cell: Cell, overall: number) => {
	const [, , c, d] = cell;
	const first = pairRate(options, cell, overall);
	const second = shrinker(options)(
		(x) => x[2] === c && x[3] === d,
		`cells ${c}/${d}`,
		overall,
	);
	const parent = logistic(
		boundedLogit(first) + boundedLogit(second) - boundedLogit(overall),
	);
	const own = options.counts.get(cell.join("/")) ?? { hits: 0, trials: 0 };
	return (
		(own.hits + options.pseudoCount * parent) /
		(own.trials + options.pseudoCount)
	);
};

const assertProbability = (value: number, cell: Cell) => {
	if (!Number.isFinite(value) || value <= 0 || value >= 1) {
		throw new Error(
			`Rate ${value} for cell ${cell.join("/")} is not in (0, 1)`,
		);
	}
};

// Each cell shrinks toward a parent that adds the log-odds of its first two and last two dimensions to the overall log-odds, with pseudoCount observations of weight on that parent
export const smoothTable = (options: SmoothOptions): Table => {
	const { counts, shape, decimals } = options;
	const overall = rateOf(total(counts.values()), "any cell", undefined);
	const raw = buildTable(shape, (cell) => smoothedRate(options, cell, overall));
	const extra = options.calibrateLastPair ? [lastPairSlicing(shape)] : [];
	const fitted = options.calibrate
		? calibrateMarginals(raw, counts, shape, extra)
		: raw;
	const scale = 10 ** decimals;
	return buildTable(shape, (cell) => {
		const rounded =
			Math.round(fitted[cell[0]]![cell[1]]![cell[2]]![cell[3]]! * scale) /
			scale;
		assertProbability(rounded, cell);
		return rounded;
	});
};
