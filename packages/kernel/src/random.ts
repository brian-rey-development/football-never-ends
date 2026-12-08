import { fmix32, fnv1a, hash32 } from "./hash.ts";

const MULBERRY_INCREMENT = 0x6d2b79f5;
const UINT32_RANGE = 4294967296;

/** A function like Math.random that replays the same sequence for a seed (mulberry32). The seed is truncated to an integer. */
export const makeSeededRandom = (seed: number): (() => number) => {
	let state = seed;
	return () => {
		state = (state + MULBERRY_INCREMENT) | 0;
		let t = Math.imul(state ^ (state >>> 15), 1 | state);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / UINT32_RANGE;
	};
};

export type Rng = () => number;

/** A uniform draw from [a, b). */
export const uniformWith = (rng: Rng, a: number, b: number): number =>
	rng() * (b - a) + a;

/** An integer in [a, b] from one draw. */
export const randIntWith = (rng: Rng, a: number, b: number): number =>
	Math.floor(rng() * (1 + b - a)) + a;

const MIN_WEIGHT = Number.MIN_VALUE;

type Weights<T> = ((item: T, index: number) => number) | readonly number[];

const weightAt = <T>(items: readonly T[], weights: Weights<T>, i: number) => {
	const raw =
		typeof weights === "function" ? weights(items[i]!, i) : weights[i]!;
	return raw < 0 || Number.isNaN(raw) ? MIN_WEIGHT : raw;
};

// Game sims pick a player on almost every play, so this keeps to plain loops
const cumulativeWeights = <T>(items: readonly T[], weights: Weights<T>) => {
	const count = typeof weights === "function" ? items.length : weights.length;
	const sums: number[] = [];
	let sum = 0;
	for (let i = 0; i < count; i++) {
		sum += weightAt(items, weights, i);
		sums.push(sum);
	}
	return sums;
};

/** One draw. Without weights a uniform pick; with weights the first item whose running weight reaches the draw, where a negative or NaN weight counts as the smallest positive number. */
export const choiceWith = <T>(
	rng: Rng,
	items: readonly T[],
	weights?: Weights<T>,
): T => {
	if (weights === undefined) {
		return items[Math.floor(rng() * items.length)]!;
	}
	const sums = cumulativeWeights(items, weights);
	const target = rng() * (sums.at(-1) ?? 0);
	for (let i = 0; i < sums.length; i++) {
		if (sums[i]! >= target) {
			return items[i]!;
		}
	}
	return items[-1]!;
};

/** A normal draw by the Marsaglia polar method, two draws per attempt. */
export const realGaussWith = (rng: Rng, mu = 0, sigma = 1): number => {
	let radius;
	let z1;
	let z2;
	do {
		z1 = 2 * rng() - 1;
		z2 = 2 * rng() - 1;
		radius = z1 * z1 + z2 * z2;
	} while (radius >= 1 || radius === 0);
	return z1 * Math.sqrt((-2 * Math.log(radius)) / radius) * sigma + mu;
};

/** A normal draw by Box-Muller, always two draws, which seeded streams keep to because the polar method's rejection loop would make the draw count depend on the values drawn, and saved leagues replay these sequences. */
export const boxMullerWith = (rng: Rng, mu: number, sigma: number): number => {
	const u = 1 - rng();
	const v = rng();
	const standard = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
	return mu + sigma * standard;
};

const MAX_TRUNC_GAUSS_TRIES = 1_000_000;

/** A normal draw redrawn until it lands in [lowerBound, upperBound]. */
export const truncGaussWith = (
	rng: Rng,
	mu = 0,
	sigma = 1,
	lowerBound = -Infinity,
	upperBound = Infinity,
): number => {
	for (let i = 0; i <= MAX_TRUNC_GAUSS_TRIES; i++) {
		const x = realGaussWith(rng, mu, sigma);
		if (x >= lowerBound && x <= upperBound) {
			return x;
		}
	}
	throw new Error("Could not find valid random number");
};

/** Fisher-Yates from the end, one draw per position, on a copy. */
export const shuffled = <T>(items: readonly T[], rng: Rng): T[] => {
	const result = [...items];
	for (let i = result.length - 1; i > 0; i--) {
		const j = Math.floor(rng() * (i + 1));
		[result[i], result[j]] = [result[j]!, result[i]!];
	}
	return result;
};

/** Fisher-Yates from the front, one draw per position, in place. */
export const shuffleInPlace = (list: unknown[], rng: Rng): void => {
	for (let i = 1; i < list.length; i++) {
		const j = Math.floor(rng() * (i + 1));
		if (j !== i) {
			[list[i], list[j]] = [list[j], list[i]];
		}
	}
};

type WeightedRows<T> = readonly (readonly [T, number])[];

/** One draw, then the first row whose running weight passes it. Undefined for no rows, the last row if rounding leaves the draw past the end. */
export const pickWeighted = <T>(
	rng: Rng,
	rows: WeightedRows<T>,
): T | undefined => {
	const total = rows.reduce((sum, [, weight]) => sum + weight, 0);
	let target = rng() * total;
	for (const [item, weight] of rows) {
		target -= weight;
		if (target < 0) {
			return item;
		}
	}
	return rows.at(-1)?.[0];
};

/** Like `pickWeighted`, for rows that must not be empty: no rows is a bug, so it throws before drawing. */
export const pickWeightedOrThrow = <T>(rng: Rng, rows: WeightedRows<T>): T => {
	if (rows.length === 0) {
		throw new Error("pickWeightedOrThrow needs at least one row");
	}
	return pickWeighted(rng, rows) as T;
};

export const pickWeightedBy = <T>(
	rng: Rng,
	items: readonly T[],
	weight: (item: T) => number,
): T | undefined =>
	pickWeighted(
		rng,
		items.map((item) => [item, weight(item)] as const),
	);

/**
 * Every stream purpose in use, with the number it has always had. A number is
 * part of every saved league's history, so it never changes and a new purpose
 * takes the next free one. `reading` and `meeting` share 7 because they were
 * added apart and keyed apart (reading adds key codes, meeting adds season,
 * week and topic), so the alias stays instead of moving either one.
 */
export const RandomPurpose = {
	identity: 1,
	traits: 2,
	voice: 3,
	quotes: 4,
	archetype: 5,
	job: 6,
	reading: 7,
	meeting: 7,
	game: 8,
	postGame: 9,
	// 10 and 11 are taken by the coaching staff work
	field: 12,
} as const;

export type RandomPurposeName = keyof typeof RandomPurpose;

export const EXECUTIVE_DOMAIN_SALT = 0x45584543;

/** Fixed person ids that give a stream no person: league wide draws and market draws. */
export const StreamEid = {
	leagueMix: -1,
	ownerMix: -2,
	coachMix: -3,
	coachOrder: -1000,
	coachPick: -1001,
	collegeCoachBase: -1_000_000,
	collegeCoachStride: 10_000,
} as const;

/** The synthetic person id of a college program's coach in a start season. */
export const collegeCoachEid = (ctid: number, startSeason: number): number =>
	StreamEid.collegeCoachBase -
	ctid * StreamEid.collegeCoachStride -
	startSeason;

/** The seed of the stream for a purpose: `seed` and `eid` first, then any extra keys that tell moments apart. */
export const streamSeed = (
	purpose: number,
	seed: number,
	eid: number,
	...extra: readonly number[]
): number => hash32([EXECUTIVE_DOMAIN_SALT, seed, eid, purpose, ...extra]);

export const streamFor = (
	purpose: number,
	seed: number,
	eid: number,
	...extra: readonly number[]
): Rng => makeSeededRandom(streamSeed(purpose, seed, eid, ...extra));

const KEY_SEPARATOR = "\u001f";

const tagged = (part: number | string) =>
	typeof part === "number" ? `n${part}` : `s${part}`;

/** A seed from a base seed and any mix of numbers and names, with numbers and names kept apart. */
export const deriveSeed = (
	seed: number,
	...parts: readonly (number | string)[]
): number => fmix32(fnv1a([seed, ...parts].map(tagged).join(KEY_SEPARATOR)));

/** The names college streams are derived with, every one a name in `deriveSeed`. */
export const CollegeStream = {
	programs: "programs",
	schedule: "schedule",
	transfer: "transfer",
	injury: "injury",
	close: "close",
	depart: "depart",
	develop: "develop",
	regimes: "regimes",
	recruit: "recruit",
	depth: "depth",
	mix: "mix",
	advisory: "advisory",
	declare: "declare",
	outlook: "outlook",
} as const;

/** Salts that tell the two draws of one play apart in the play location hash. */
export const PlayLocationSalt = { pass: 1, run: 2 } as const;

/** Where the scouting noise hash starts, and the seed step between flat test players. */
export const ScoutingStream = {
	noiseStart: 0x9e3779b1 ^ 0xdeadbeef,
	flatSeedStep: 100_003,
} as const;
