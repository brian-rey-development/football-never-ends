import {
	FOURTH_DOWN_DISTANCE_BUCKETS,
	FOURTH_DOWN_SCORE_BUCKETS,
	FOURTH_DOWN_ZONE_BUCKETS,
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

// The [score][phase] slices are calibrated like distance and zone, because the parent blend adds their log-odds to those of the field and so misses how much more a team that trails late goes for it deep in its own end. Held out a season at a time, it raises the log-likelihood of the go choice from -2765.1 to -2679.1 on the old score buckets.
const smooth = (
	counts: Counts,
	phaseCount: number,
	pairShrinksTowardSecond: boolean,
) => {
	const table = smoothTable({
		counts,
		shape: [
			FOURTH_DOWN_DISTANCE_BUCKETS,
			FOURTH_DOWN_ZONE_BUCKETS,
			FOURTH_DOWN_SCORE_BUCKETS,
			phaseCount,
		],
		pseudoCount: SMOOTHING_PSEUDO_COUNT,
		marginalPseudoCount: MARGINAL_PSEUDO_COUNT,
		calibrate: true,
		decimals: TABLE_DECIMALS,
		allowEmptyMarginals: true,
		pairShrinksTowardSecond,
		calibrateLastPair: true,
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

export const smoothGo = (counts: Counts, phaseCount: number) =>
	smooth(counts, phaseCount, false);

// Field position decides a kick: no NFL team punted from inside the opponent's 20 in the three seasons, at any distance, so a distance that kicked a handful of times there shrinks toward its zone and not toward the punts of the whole field. Held out a season at a time, it raises the log-likelihood of the kick choice from -506.4 to -366.6 on the old score buckets.
export const smoothKick = (counts: Counts, phaseCount: number) =>
	smooth(counts, phaseCount, true);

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
