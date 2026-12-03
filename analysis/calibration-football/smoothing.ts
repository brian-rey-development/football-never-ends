import { logistic } from "@fne/kernel";
import { boundedLogit } from "@fne/football/sim";
import { calibrateMarginals } from "./calibration.ts";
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
};

const smoothedRate = (
	{
		counts,
		pseudoCount,
		marginalPseudoCount,
		allowEmptyMarginals,
	}: SmoothOptions,
	cell: Cell,
	overall: number,
) => {
	const [a, b, c, d] = cell;
	const shrink = (tally: Tally, label: string) => {
		if (tally.trials === 0 && !allowEmptyMarginals) {
			throw new Error(`No observations for ${label}`);
		}
		return shrunkRate(tally, overall, marginalPseudoCount);
	};
	const first = shrink(
		marginal(counts, (x) => x[0] === a && x[1] === b),
		`cells ${a}/${b}`,
	);
	const second = shrink(
		marginal(counts, (x) => x[2] === c && x[3] === d),
		`cells ${c}/${d}`,
	);
	const parent = logistic(
		boundedLogit(first) + boundedLogit(second) - boundedLogit(overall),
	);
	const own = counts.get(cell.join("/")) ?? { hits: 0, trials: 0 };
	return (own.hits + pseudoCount * parent) / (own.trials + pseudoCount);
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
	const fitted = options.calibrate
		? calibrateMarginals(raw, counts, shape)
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
