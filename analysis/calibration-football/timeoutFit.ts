import {
	timeoutCell,
	timeoutIndex,
	TIMEOUT_BUCKET_EDGES,
	TIMEOUT_CELLS,
	TIMEOUT_SHAPE,
	type TimeoutCell,
	type TimeoutClockClass,
} from "@fne/football/sim";
import { NFL_PERIODS, NFL_QUARTER_MINUTES } from "./constants.ts";
import { required } from "./stats.ts";
import { isExposure, isUnknownExposure } from "./timeoutExposure.ts";
import { TIMEOUT_PSEUDO_HITS } from "./timeoutPrior.ts";
import type { LogSnap } from "./types.ts";

const RATE_DECIMALS = 4;
const ROLES = ["offense", "defense"] as const;

type Counts = { n: number; hits: number };
type TimeoutObservation = { cell: TimeoutCell; hit: boolean; weight: number };

// A kneel is told apart from the plays that leave the clock running, see TIMEOUT_CLOCK_CLASSES, unless pooled is set, which is what the table did before and is there to be compared against
const clockClassOf = (s: LogSnap, pooledKneels: boolean): TimeoutClockClass => {
	if (s.kind === "kneel" && !pooledKneels) {
		return "kneel";
	}
	return s.clockClass === "stopped" ? "stopped" : "running";
};

const situationOf = (s: LogSnap) => ({
	quarter: s.quarter,
	numPeriods: NFL_PERIODS,
	minutesLeft: s.minutesLeft,
	quarterMinutes: NFL_QUARTER_MINUTES,
	scoreDiff: s.scoreDiff,
});

const sideOf = (s: LogSnap, role: (typeof ROLES)[number]) =>
	role === "offense"
		? { left: s.offenseLeft, hit: s.offenseTimeout }
		: { left: s.defenseLeft, hit: s.defenseTimeout };

// The share of out of bounds plays that stop the clock, by the period and the minute bucket the table has, because the NFL clock restarts when the ball is ready and so an out of bounds play stops it for good only late in a half. It is read from the plays that had no timeout after them, whose gap says which they were.
const unknownSplit = (snaps: readonly LogSnap[]) => {
	const tallies = new Map<string, { stopped: number; all: number }>();
	snaps.forEach((s, index) => {
		if (s.outOfBounds !== true || !isExposure(s, snaps[index + 1])) {
			return;
		}
		const cell = timeoutCell(situationOf(s), "offense", "running", 1);
		const key = `${cell.period}.${cell.bucket}`;
		const row = tallies.get(key) ?? { stopped: 0, all: 0 };
		row.all += 1;
		row.stopped += s.clockClass === "stopped" ? 1 : 0;
		tallies.set(key, row);
	});
	return (cell: TimeoutCell) => {
		const row = tallies.get(`${cell.period}.${cell.bucket}`);
		return row === undefined ? 0 : row.stopped / row.all;
	};
};

// A snap whose class is unknown is counted twice, as a stopped clock with the weight of the share of out of bounds plays that stop it and as a running clock with the rest, and both are hits because the timeout was called. This keeps the timeouts after an out of bounds play in the rates, which dropping the snap lost, while leaving its class to the clock the sim has at that minute.
const unknownObservations = (
	s: LogSnap,
	stoppedShare: (cell: TimeoutCell) => number,
): TimeoutObservation[] =>
	ROLES.flatMap((role) => {
		const { left, hit } = sideOf(s, role);
		if (left < 1) {
			return [];
		}
		const share = stoppedShare(
			timeoutCell(situationOf(s), role, "running", left),
		);
		return (["stopped", "running"] as const).map((clockClass) => ({
			cell: timeoutCell(situationOf(s), role, clockClass, left),
			hit,
			weight: clockClass === "stopped" ? share : 1 - share,
		}));
	});

const knownObservations = (s: LogSnap, pooledKneels: boolean) =>
	ROLES.flatMap((role) => {
		const { left, hit } = sideOf(s, role);
		if (left < 1) {
			return [];
		}
		const clockClass = clockClassOf(s, pooledKneels);
		return [
			{
				cell: timeoutCell(situationOf(s), role, clockClass, left),
				hit,
				weight: 1,
			},
		];
	});

const observationsOf = (
	snaps: readonly LogSnap[],
	pooledKneels: boolean,
	stoppedShare: (cell: TimeoutCell) => number,
): TimeoutObservation[] =>
	snaps.flatMap((s, index) => {
		if (isExposure(s, snaps[index + 1])) {
			return knownObservations(s, pooledKneels);
		}
		return isUnknownExposure(s, snaps[index + 1])
			? unknownObservations(s, stoppedShare)
			: [];
	});

// The bucket each of the table's buckets is counted in, which is itself unless a coarser layout is compared against it
export type BucketLayout = readonly number[];
export const TABLE_BUCKETS: BucketLayout = Array.from(
	{ length: TIMEOUT_SHAPE.buckets },
	(_, bucket) => bucket,
);
// A coarser layout, given by the edges it keeps, which must be some of the table's so that its buckets are the table's pooled. Each bucket of the table lies between its own edge and the one before, so a point at its lower edge says which bucket of the coarser layout holds it.
const coarserBuckets = (edges: readonly number[]): BucketLayout => {
	const tableEdges: readonly number[] = TIMEOUT_BUCKET_EDGES;
	const missing = edges.filter((edge) => !tableEdges.includes(edge));
	if (missing.length > 0) {
		throw new RangeError(`Not edges of the table: ${missing.join(", ")}`);
	}
	return [...tableEdges, 0].map(
		(lowerEdge) => edges.filter((edge) => lowerEdge < edge).length,
	);
};

// The six buckets the table had before the fourth and fifth minutes and the sixth and seventh were told apart
export const SIX_BUCKET_EDGES = [8, 5, 3, 2, 1];
export const SIX_BUCKETS: BucketLayout = coarserBuckets(SIX_BUCKET_EDGES);

// Each key adds one dimension to the one before it, in the order role, period and clock class (running, stopped or a kneel), then bucket, then margin, then timeouts left
const timeoutKeys = (c: TimeoutCell, layout: BucketLayout) => {
	const base = `${c.role}.${c.period}.${c.clockClass}`;
	const bucket = `${base}.${required(layout[c.bucket], "bucket layout")}`;
	const margin = `${bucket}.${c.margin}`;
	return [base, bucket, margin, `${margin}.${c.left}`];
};

const tally = (
	observations: readonly TimeoutObservation[],
	layout: BucketLayout,
) => {
	const counts = new Map<string, Counts>();
	for (const { cell, hit, weight } of observations) {
		for (const key of timeoutKeys(cell, layout)) {
			const row = counts.get(key) ?? { n: 0, hits: 0 };
			row.n += weight;
			row.hits += hit ? weight : 0;
			counts.set(key, row);
		}
	}
	return counts;
};

// What a cell is pulled toward the rate of the cell one dimension coarser by, as hits and snaps at that rate
export type Prior = (parent: number) => { hits: number; snaps: number };

// A fixed number of hits, which weighs as many snaps as it takes to see that many hits at the coarser rate, so a rare event is held as loosely as a common one. A coarser rate of zero weighs infinitely many snaps, which is right because it means no snap in it had a hit and every cell below is a part of it.
export const pseudoHitsPrior =
	(hits: number): Prior =>
	(parent) => ({ hits, snaps: hits / parent });

// The first prior, a fixed number of snaps whatever the rate
export const pseudoSnapsPrior =
	(snaps: number): Prior =>
	(parent) => ({ hits: snaps * parent, snaps });

const pulled = (row: Counts, parent: number, prior: Prior) => {
	const pseudo = prior(parent);
	return (row.hits + pseudo.hits) / (row.n + pseudo.snaps);
};

const shrunkRate = (
	counts: Map<string, Counts>,
	cell: TimeoutCell,
	prior: Prior,
	layout: BucketLayout,
) =>
	timeoutKeys(cell, layout).reduce((parent, key, level) => {
		const row = counts.get(key) ?? { n: 0, hits: 0 };
		if (level === 0) {
			return row.n === 0 ? 0 : row.hits / row.n;
		}
		return pulled(row, parent, prior);
	}, 0);

// The inverse of timeoutIndex
export const cellAt = (index: number): TimeoutCell => {
	let rest = index;
	const digit = (size: number) => {
		const value = rest % size;
		rest = Math.floor(rest / size);
		return value;
	};
	const left = digit(TIMEOUT_SHAPE.left);
	const bucket = digit(TIMEOUT_SHAPE.buckets);
	const margin = digit(TIMEOUT_SHAPE.margins);
	const clockClass = digit(TIMEOUT_SHAPE.clockClasses);
	const period = digit(TIMEOUT_SHAPE.periods);
	const role = digit(TIMEOUT_SHAPE.roles);
	return {
		role: role === 0 ? 0 : 1,
		period,
		clockClass,
		margin,
		bucket,
		left,
	};
};

// The chance a team calls a timeout after a snap, by who it is (offense or defense), the period, whether the play stopped the clock, the margin, the minutes left and the timeouts it has left, over every snap where it still had one
const shrunkRates = (
	snaps: readonly LogSnap[],
	prior: Prior,
	layout: BucketLayout,
	pooledKneels: boolean,
) => {
	const counts = tally(
		observationsOf(snaps, pooledKneels, unknownSplit(snaps)),
		layout,
	);
	return Array.from({ length: TIMEOUT_CELLS }, (_, index) =>
		shrunkRate(counts, cellAt(index), prior, layout),
	);
};

export const fitTimeoutRates = (
	snaps: readonly LogSnap[],
	prior = pseudoHitsPrior(TIMEOUT_PSEUDO_HITS),
	layout: BucketLayout = TABLE_BUCKETS,
) =>
	shrunkRates(snaps, prior, layout, false).map((rate) =>
		Number(rate.toFixed(RATE_DECIMALS)),
	);

const MIN_SCORED_RATE = 1e-6;

// Log-likelihood of the timeouts in test under the rates fitted on train, which is what the prior is chosen by
export const heldOutLogLikelihood = (
	train: readonly LogSnap[],
	test: readonly LogSnap[],
	prior: Prior,
	layout: BucketLayout = TABLE_BUCKETS,
	pooledKneels = false,
) => {
	const rates = shrunkRates(train, prior, layout, pooledKneels);
	const split = unknownSplit(train);
	return observationsOf(test, pooledKneels, split).reduce(
		(total, { cell, hit, weight }) => {
			const rate = required(rates[timeoutIndex(cell)], "timeout rate");
			const p = Math.min(1 - MIN_SCORED_RATE, Math.max(MIN_SCORED_RATE, rate));
			return total + weight * Math.log(hit ? p : 1 - p);
		},
		0,
	);
};
