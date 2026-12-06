import { fmix32, makeSeededRandom, uint32ToOpenUnit } from "@fne/kernel";
import { describe, expect, test } from "vitest";
import { brownian, GRID_RATIO, GRID_TOP } from "./noise.ts";

const SEEDS = [1, 2, 3, 4];
const DRAWS_PER_SEED = 25_000;
const UINT32_RANGE = 2 ** 32;
const LOG_LOW = -12;
const GRID_LEVELS = 7;
const BISECTIONS = 9;
const TABLE_ERROR = 1.2e-5;
const MAX_DRAWS = GRID_LEVELS + BISECTIONS;
const MAX_ERROR = TABLE_ERROR * Math.sqrt(GRID_TOP) * MAX_DRAWS;

// The implementation before the grid was walked in loops over plain numbers, with the exact inverse normal CDF where brownian reads a table. Both walk the same leaves, so they differ only by what the table is off by in each normal, which the largest sd and the most draws a walk has bound below.
const reference = (() => {
	const A = [
		-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269,
		-30.66479806614716, 2.506628277459239,
	] as const;
	const B = [
		-54.47609879822406, 161.5858368580409, -155.6989798598866,
		66.80131188771972, -13.28068155288572,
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
	const normalAt = (base: number, node: number) =>
		inverseNormalCdf(
			uint32ToOpenUnit(fmix32(base ^ Math.imul(node + 1, 0x85ebca6b))),
		);
	type Point = { v: number; b: number };
	type Cell = {
		loV: number;
		loB: number;
		hiV: number;
		hiB: number;
		index: number;
	};
	const descend = (base: number, hi: Point, level: number): Point => {
		const v = hi.v * GRID_RATIO;
		return {
			v,
			b:
				hi.b * GRID_RATIO +
				Math.sqrt(v * (1 - GRID_RATIO)) * normalAt(base, level),
		};
	};
	const findCell = (
		base: number,
		variance: number,
		hi: Point,
		level: number,
	): Cell => {
		if (level === GRID_LEVELS) {
			return { loV: 0, loB: 0, hiV: hi.v, hiB: hi.b, index: level };
		}
		const lo = descend(base, hi, level);
		return variance >= lo.v
			? { loV: lo.v, loB: lo.b, hiV: hi.v, hiB: hi.b, index: level }
			: findCell(base, variance, lo, level + 1);
	};
	const snapToLeaf = (base: number, cell: Cell, variance: number) => {
		let { loV, loB, hiV, hiB } = cell;
		let bridgeSd = Math.sqrt(hiV - loV) / 2;
		let path = 1;
		for (let depth = 0; depth < BISECTIONS; depth++) {
			const midV = (loV + hiV) / 2;
			const midB =
				(loB + hiB) / 2 +
				bridgeSd * normalAt(base, cell.index * 2 ** BISECTIONS + path);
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
	return (base: number, variance: number) => {
		if (variance > GRID_TOP) {
			throw new RangeError(`Variance ${variance} is above ${GRID_TOP}`);
		}
		if (variance <= 0) {
			return 0;
		}
		const top = { v: GRID_TOP, b: Math.sqrt(GRID_TOP) * normalAt(base, 0) };
		return snapToLeaf(base, findCell(base, variance, top, 1), variance);
	};
})();

// Every grid level, the edges and middles of the leaves of the upper cells, where a comparison flips, and values next to them
const edgeVariances = () => {
	const edges = [GRID_TOP, Number.MIN_VALUE, 1e-300, Number.NaN];
	let hi = GRID_TOP;
	for (let level = 1; level <= GRID_LEVELS; level++) {
		const lo = level === GRID_LEVELS ? 0 : hi * GRID_RATIO;
		const leaves = 2 ** BISECTIONS;
		for (let leaf = 0; leaf <= 2 * leaves; leaf += level <= 2 ? 1 : 97) {
			const v = lo + ((hi - lo) * leaf) / (2 * leaves);
			edges.push(v, v * (1 + Number.EPSILON), v * (1 - Number.EPSILON));
		}
		hi = lo;
	}
	return edges.filter((v) => !(v > GRID_TOP));
};

const drawVariance = (random: () => number) =>
	random() < 0.5
		? GRID_TOP * (1 - random())
		: GRID_TOP * 10 ** (LOG_LOW * random());

const expectSame = (base: number, variance: number) => {
	const expected = reference(base, variance);
	const actual = brownian(base, variance);
	if (!(Math.abs(actual - expected) <= MAX_ERROR)) {
		expect({ base, variance, actual }).toEqual({ base, variance, expected });
	}
};

describe("brownian matches the exact-quantile implementation to within the table error", () => {
	test("on seeded draws of base and variance", () => {
		for (const seed of SEEDS) {
			const random = makeSeededRandom(seed);
			for (let i = 0; i < DRAWS_PER_SEED; i++) {
				expectSame(Math.floor(random() * UINT32_RANGE), drawVariance(random));
			}
		}
	});

	test("at the edges and middles of the grid's leaves", () => {
		const random = makeSeededRandom(SEEDS[0]!);
		for (const variance of edgeVariances()) {
			expectSame(Math.floor(random() * UINT32_RANGE), variance);
		}
	});

	test("outside the grid", () => {
		expect(() => brownian(1, GRID_TOP * (1 + Number.EPSILON))).toThrow(
			RangeError,
		);
		for (const variance of [0, -0, -1, Number.NEGATIVE_INFINITY]) {
			expectSame(7, variance);
		}
	});
});
