import {
	FOURTH_DOWN_DISTANCE_BUCKETS,
	FOURTH_DOWN_ZONE_BUCKETS,
	SCORE_BUCKETS,
	type TimePhase,
} from "@fne/football/sim";
import { assertMarginalsMatch } from "./calibration.ts";
import { addCount, type Counts, type Table } from "./counts.ts";
import type { Decision } from "./fourthDownDecisions.ts";
import { smoothTable } from "./smoothing.ts";

const SMOOTHING_PSEUDO_COUNT = 20;
const MARGINAL_PSEUDO_COUNT = 10;
const MARGINAL_TOTAL_TOLERANCE = 0.03;
export const TABLE_DECIMALS = 4;

export type PhaseOf = (phase: TimePhase) => number;

export const smooth = (counts: Counts, phaseCount: number) => {
	const table = smoothTable({
		counts,
		shape: [
			FOURTH_DOWN_DISTANCE_BUCKETS,
			FOURTH_DOWN_ZONE_BUCKETS,
			SCORE_BUCKETS,
			phaseCount,
		],
		pseudoCount: SMOOTHING_PSEUDO_COUNT,
		marginalPseudoCount: MARGINAL_PSEUDO_COUNT,
		calibrate: true,
		decimals: TABLE_DECIMALS,
		allowEmptyMarginals: true,
	});
	for (const dimension of [0, 1] as const) {
		assertMarginalsMatch({
			table,
			counts,
			dimension,
			tolerance: MARGINAL_TOTAL_TOLERANCE,
		});
	}
	return table;
};

export const cellOf = (d: Decision, phaseOf: PhaseOf) =>
	[d.cell[0], d.cell[1], d.cell[2], phaseOf(d.timePhase)] as const;

export const goCounts = (decisions: readonly Decision[], phaseOf: PhaseOf) => {
	const counts: Counts = new Map();
	for (const d of decisions) {
		addCount(counts, cellOf(d, phaseOf), d.choice === "go");
	}
	return counts;
};

export const kickCounts = (
	decisions: readonly Decision[],
	phaseOf: PhaseOf,
) => {
	const counts: Counts = new Map();
	for (const d of decisions.filter((x) => x.choice !== "go")) {
		addCount(counts, cellOf(d, phaseOf), d.choice === "fieldGoal");
	}
	return counts;
};

export const rateIn = (table: Table, cell: readonly number[]) =>
	table[cell[0]!]![cell[1]!]![cell[2]!]![cell[3]!]!;
