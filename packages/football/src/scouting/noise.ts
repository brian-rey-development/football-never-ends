import {
	fmix32,
	hashCharsFrom,
	ScoutingStream,
	uint32ToOpenUnit,
	clamp,
} from "@fne/kernel";
import { SCOUTING_CONSTANTS } from "./constants.ts";
import type { PlayerKey } from "./types.ts";

type KeyedPlayer = {
	pid?: number;
	firstName: string;
	lastName: string;
	born: { year: number };
};

const NODE_MULTIPLIER = 0x85ebca6b;

const HASH_START = ScoutingStream.noiseStart;

// Acklam's rational approximation of the inverse normal CDF, good to about 1e-9, so one hash gives one normal draw
const A = [
	-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269,
	-30.66479806614716, 2.506628277459239,
] as const;
const B = [
	-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972,
	-13.28068155288572,
] as const;
const C = [
	-0.007784894002430293, -0.3223964580411365, -2.400758277161838,
	-2.549732539343734, 4.374664141464968, 2.938163982698783,
] as const;
const D = [
	0.007784695709041462, 0.3224671290700398, 2.445134137142996,
	3.754408661907416,
] as const;
const TAIL_START = 0.02425;

const tail = (q: number) =>
	(((((C[0] * q + C[1]) * q + C[2]) * q + C[3]) * q + C[4]) * q + C[5]) /
	((((D[0] * q + D[1]) * q + D[2]) * q + D[3]) * q + 1);

const inverseNormalCdf = (u: number) => {
	if (u < TAIL_START) {
		return tail(Math.sqrt(-2 * Math.log(u)));
	}
	if (u > 1 - TAIL_START) {
		return -tail(Math.sqrt(-2 * Math.log(1 - u)));
	}
	const q = u - 0.5;
	const r = q * q;
	return (
		((((((A[0] * r + A[1]) * r + A[2]) * r + A[3]) * r + A[4]) * r + A[5]) *
			q) /
		(((((B[0] * r + B[1]) * r + B[2]) * r + B[3]) * r + B[4]) * r + 1)
	);
};

// Draw number `node` of the stream that starts at `base`, as a standard normal. Never 0 or 1 exactly, so the tails are safe.
const normalAt = (base: number, node: number) =>
	inverseNormalCdf(
		uint32ToOpenUnit(fmix32(base ^ Math.imul(node + 1, NODE_MULTIPLIER))),
	);

// Error is a Brownian motion in variance time: the error of an estimate with variance v is B(v), so two readings at different precision have Cov(e1, e2) = min(v1, v2). That is how knowledge nests, because a more precise reading is a less precise one plus information. B is a geometric grid of independent increments refined by Brownian bridges, and a variance is snapped to the nearest of the leaves of its cell, which makes the covariance exactly the smaller snapped variance.
export const GRID_TOP = 1 / SCOUTING_CONSTANTS.PRIOR_PRECISION;
export const GRID_RATIO = 0.25;
const GRID_LEVELS = 7;
const BISECTIONS = 9;
const CELL_STRIDE = 2 ** BISECTIONS;

// The most a variance moves, as a share of it, when snapped to a leaf (at the lower edge of a cell). The bottom cell reaches 0 and has no such bound, but it is only for variances far below any real one.
export const MAX_VARIANCE_SNAP = (1 / GRID_RATIO - 1) / 2 ** (BISECTIONS + 1);

// The variance of each level of the grid and the sd of the increment that reaches it from the level above, worked out with the same operations a descent would do, so they are the same numbers
const LEVEL_VARIANCES: number[] = [GRID_TOP];
const LEVEL_SDS: number[] = [Math.sqrt(GRID_TOP)];
for (let level = 1; level < GRID_LEVELS; level++) {
	const v = LEVEL_VARIANCES[level - 1]! * GRID_RATIO;
	LEVEL_VARIANCES.push(v);
	LEVEL_SDS.push(Math.sqrt(v * (1 - GRID_RATIO)));
}

// The cell of the grid a variance is in, with B at both of its ends. One object reused by every call, because brownian runs for every rating of every estimate and an object per call, or per level of a recursive descent, costs more than the draws.
const cell = { loV: 0, loB: 0, hiV: 0, hiB: 0, index: 0 };

const setCell = (index: number, loV: number, loB: number, hiB: number) => {
	cell.index = index;
	cell.loV = loV;
	cell.loB = loB;
	cell.hiV = LEVEL_VARIANCES[index - 1]!;
	cell.hiB = hiB;
};

const findCell = (base: number, variance: number) => {
	let hiB = LEVEL_SDS[0]! * normalAt(base, 0);
	for (let level = 1; level < GRID_LEVELS; level++) {
		const v = LEVEL_VARIANCES[level]!;
		const b = hiB * GRID_RATIO + LEVEL_SDS[level]! * normalAt(base, level);
		if (variance >= v) {
			setCell(level, v, b, hiB);
			return;
		}
		hiB = b;
	}
	setCell(GRID_LEVELS, 0, 0, hiB);
};

// Bisects the cell down to its leaf around the variance with Brownian bridges and returns B at the nearer leaf boundary
const snapToLeaf = (base: number, variance: number) => {
	let { loV, loB, hiV, hiB } = cell;
	const nodeStart = cell.index * CELL_STRIDE;
	let bridgeSd = Math.sqrt(hiV - loV) / 2;
	let path = 1;
	for (let depth = 0; depth < BISECTIONS; depth++) {
		const midV = (loV + hiV) / 2;
		const midB = (loB + hiB) / 2 + bridgeSd * normalAt(base, nodeStart + path);
		const upper = variance > midV;
		path = path * 2 + (upper ? 1 : 0);
		bridgeSd /= Math.SQRT2;
		if (upper) {
			loV = midV;
			loB = midB;
		} else {
			hiV = midV;
			hiB = midB;
		}
	}
	return variance - loV < hiV - variance ? loB : hiB;
};

export const brownian = (base: number, variance: number) => {
	if (variance > GRID_TOP) {
		throw new RangeError(`Variance ${variance} is above ${GRID_TOP}`);
	}
	if (variance <= 0) {
		return 0;
	}
	findCell(base, variance);
	return snapToLeaf(base, variance);
};

export const getPlayerKey = (p: KeyedPlayer): PlayerKey =>
	p.pid ?? `name:${p.firstName} ${p.lastName} ${p.born.year}`;

// The part of a ratings row that the new half of its error depends on. An injury adds a second row in the same season, and with the same error in both the difference between them would be exactly the true drop. Keyed by the injury, the persistent half still cancels but the half that is new in each row adds noise to the difference, which attenuates the drop and does not hide it, most for a player nobody has scouted and least for a well-scouted one.
export const getRowKey = (row: { season: number; injuryIndex?: number }) =>
	`${row.season}:${row.injuryIndex ?? ""}`;

const { RHO, Z_CAP } = SCOUTING_CONSTANTS;
const ROW_SHARE = Math.sqrt(1 - RHO ** 2);

// Deterministic error, in rating points, of one (league seed, player, perspective team, row), for a rating at an estimate variance. Part of it persists from row to row and part is new in each row. It is clamped at Z_CAP sds, which keeps about 0.995 of its variance.
export const createErrorSource = (
	p: KeyedPlayer,
	perspectiveTid: number,
	rowKey: string,
	seed: number,
) => {
	const playerState = hashCharsFrom(
		HASH_START,
		`${seed}:${getPlayerKey(p)}:${perspectiveTid}:`,
	);
	const rowSuffix = `:${rowKey}`;
	return (ratingKey: string, variance: number) => {
		const keyState = hashCharsFrom(playerState, ratingKey);
		const error =
			RHO * brownian(fmix32(keyState), variance) +
			ROW_SHARE *
				brownian(fmix32(hashCharsFrom(keyState, rowSuffix)), variance);
		const limit = Z_CAP * Math.sqrt(variance);
		return clamp(error, -limit, limit);
	};
};

export type ErrorSource = ReturnType<typeof createErrorSource>;

export const getError = (
	p: KeyedPlayer,
	perspectiveTid: number,
	ratingKey: string,
	rowKey: string,
	seed: number,
	variance: number,
) => createErrorSource(p, perspectiveTid, rowKey, seed)(ratingKey, variance);

// A standard normal for node `node` of the stream named `key`, for draws that belong to no player
export const namedNormal = (key: string, node: number) =>
	normalAt(fmix32(hashCharsFrom(HASH_START, key)), node);

// A uniform strictly between 0 and 1 for the stream named `key`, from one hash
// namedUniform for the keys that begin with `prefix`, hashing the prefix once. The hash goes on from where the prefix left it, so it is the same number as namedUniform of the two parts joined.
export const createNamedUniform = (prefix: string) => {
	const state = hashCharsFrom(HASH_START, prefix);
	return (suffix: string) =>
		uint32ToOpenUnit(fmix32(hashCharsFrom(state, suffix)));
};
