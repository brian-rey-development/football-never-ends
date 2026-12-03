import {
	AIR_YARDS_BOUNDS,
	bucketOf,
	PASS_LOCATIONS,
	PASS_OUTCOMES,
	RUN_KINDS,
	RUN_LANES,
	type PassLocationRates,
	type RunLaneRates,
} from "@fne/football";
import { RUN_CLASS_LABELS, runClass } from "@fne/football/sim";
import type { RowReader } from "./rowReader.ts";

export const LOCATION_COLUMNS = [
	"play_type",
	"sack",
	"qb_kneel",
	"qb_scramble",
	"pass_location",
	"air_yards",
	"complete_pass",
	"interception",
	"run_location",
	"run_gap",
	"yards_gained",
] as const;

export type LocationReader = RowReader<(typeof LOCATION_COLUMNS)[number]>;

const PSEUDO_COUNT = 30;
const DECIMALS = 4;
const MIDDLE = "middle";

type Tally = number[][][];

const zeros = (a: number, b: number, c: number): Tally =>
	Array.from({ length: a }, () =>
		Array.from({ length: b }, () => new Array<number>(c).fill(0)),
	);

export type LocationCounts = { pass: Tally; run: Tally };

export const emptyLocationCounts = (): LocationCounts => ({
	pass: zeros(
		AIR_YARDS_BOUNDS.length,
		PASS_OUTCOMES.length,
		PASS_LOCATIONS.length,
	),
	run: zeros(RUN_KINDS.length, RUN_CLASS_LABELS.length, RUN_LANES.length),
});

const passOutcome = (r: LocationReader) => {
	if (r.flag("interception")) {
		return PASS_OUTCOMES.indexOf("interception");
	}
	return PASS_OUTCOMES.indexOf(
		r.flag("complete_pass") ? "complete" : "incomplete",
	);
};

const countPass = (r: LocationReader, counts: LocationCounts) => {
	const airYards = r.number("air_yards");
	const location = PASS_LOCATIONS.findIndex(
		(l) => l === r.text("pass_location"),
	);
	if (r.flag("sack") || airYards === undefined || location === -1) {
		return;
	}
	counts.pass[bucketOf(AIR_YARDS_BOUNDS, airYards)]![passOutcome(r)]![
		location
	]! += 1;
};

const laneOf = (r: LocationReader): number => {
	const side = r.text("run_location");
	if (side === MIDDLE) {
		return RUN_LANES.indexOf("middle");
	}
	const gap = r.text("run_gap");
	const lane = `${side}${gap.charAt(0).toUpperCase()}${gap.slice(1)}`;
	return RUN_LANES.findIndex((l) => l === lane);
};

const countRun = (r: LocationReader, counts: LocationCounts) => {
	const yards = r.number("yards_gained");
	const lane = laneOf(r);
	if (r.flag("qb_kneel") || yards === undefined || lane === -1) {
		return;
	}
	const kind = r.flag("qb_scramble") ? 1 : 0;
	counts.run[kind]![runClass(yards)]![lane]! += 1;
};

// nflverse stores a scramble as a run row, and a run to the left or right always names its gap, so a row without one cannot be placed in a lane and is dropped
export const collectLocations = async (
	rows: AsyncIterable<LocationReader>,
	counts: LocationCounts,
) => {
	for await (const r of rows) {
		const playType = r.text("play_type");
		if (playType === "pass") {
			countPass(r, counts);
		} else if (playType === "run") {
			countRun(r, counts);
		}
	}
};

const sumInto = (target: number[], source: readonly number[]) =>
	source.forEach((v, i) => {
		target[i]! += v;
	});

const rates = (counts: readonly number[], prior: readonly number[]) => {
	const priorTotal = prior.reduce((a, b) => a + b, 0);
	if (priorTotal === 0) {
		throw new Error("No plays to build location rates from");
	}
	const smoothed = counts.map(
		(c, i) => c + (PSEUDO_COUNT * prior[i]!) / priorTotal,
	);
	const total = smoothed.reduce((a, b) => a + b, 0);
	return smoothed.map((v) => Number((v / total).toFixed(DECIMALS)));
};

const pooled = (cells: readonly (readonly number[])[]) => {
	const total = new Array<number>(cells[0]!.length).fill(0);
	cells.forEach((cell) => sumInto(total, cell));
	return total;
};

// Each cell is pulled toward the same group with the outcome (or run class) ignored, so a rare cell such as a deep interception does not take its few raw counts at face value
const smoothGroups = (groups: Tally): number[][][] =>
	groups.map((cells) => {
		const prior = pooled(cells);
		return cells.map((cell) => rates(cell, prior));
	});

export const fitLocationRates = (
	counts: LocationCounts,
): { pass: PassLocationRates; run: RunLaneRates } => ({
	pass: smoothGroups(counts.pass),
	run: smoothGroups(counts.run),
});
