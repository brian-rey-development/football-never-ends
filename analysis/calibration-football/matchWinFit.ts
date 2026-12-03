import { lookupExpectedPoints, type EpModel, winFeatures } from "@fne/football";
import { fitLogistic, predict, type Sample } from "./logistic.ts";
import type { MatchRow } from "./matchRows.ts";

const RIDGE = 1e-3;
const MAX_ITERATIONS = 50;
const TOLERANCE = 1e-9;
const COEFFICIENT_DECIMALS = 6;
const MIN_LOG_PROBABILITY = 1e-4;
export const CALIBRATION_BINS = 10;

export const featuresOf = (row: MatchRow, model: EpModel) =>
	winFeatures({
		scoreDiff: row.scoreDiff,
		secondsLeft: row.secondsLeft,
		ep: lookupExpectedPoints(model, row),
		timeoutsOffense: row.timeoutsOffense,
		timeoutsDefense: row.timeoutsDefense,
		spread: row.spread,
	});

export const fitWinCoefficients = (
	rows: readonly MatchRow[],
	model: EpModel,
): number[] => {
	const samples: Sample[] = rows.map((row) => ({
		x: featuresOf(row, model),
		y: row.won ? 1 : 0,
	}));
	return fitLogistic(samples, {
		ridge: RIDGE,
		maxIterations: MAX_ITERATIONS,
		tolerance: TOLERANCE,
	}).map((b) => Number(b.toFixed(COEFFICIENT_DECIMALS)));
};

export type Scored = { p: number; won: boolean };

export const scoreWith = (
	rows: readonly MatchRow[],
	probability: (row: MatchRow) => number,
): Scored[] => rows.map((row) => ({ p: probability(row), won: row.won }));

export const modelScorer =
	(beta: readonly number[], model: EpModel) => (row: MatchRow) =>
		predict(beta, featuresOf(row, model));

export const brier = (scored: readonly Scored[]) =>
	scored.reduce((t, { p, won }) => t + (p - (won ? 1 : 0)) ** 2, 0) /
	scored.length;

export const logLoss = (scored: readonly Scored[]) =>
	-scored.reduce((t, { p, won }) => {
		const q = Math.min(
			Math.max(p, MIN_LOG_PROBABILITY),
			1 - MIN_LOG_PROBABILITY,
		);
		return t + Math.log(won ? q : 1 - q);
	}, 0) / scored.length;

export type CalibrationBin = {
	low: number;
	high: number;
	n: number;
	predicted: number;
	actual: number;
};

export const calibration = (scored: readonly Scored[]): CalibrationBin[] =>
	Array.from({ length: CALIBRATION_BINS }, (_, bin) => {
		const low = bin / CALIBRATION_BINS;
		const high = (bin + 1) / CALIBRATION_BINS;
		const inBin = scored.filter(
			({ p }) => p >= low && (p < high || bin === CALIBRATION_BINS - 1),
		);
		const n = inBin.length;
		const avg = (value: (s: Scored) => number) =>
			n === 0 ? 0 : inBin.reduce((t, s) => t + value(s), 0) / n;
		return {
			low,
			high,
			n,
			predicted: avg((s) => s.p),
			actual: avg((s) => (s.won ? 1 : 0)),
		};
	});
