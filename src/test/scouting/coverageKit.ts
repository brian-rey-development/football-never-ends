import {
	getRange,
	asRecord,
	MAX_RATING,
	MIN_RATING,
} from "@fne/football/scouting";
import { mean, variance } from "../harness/stats.ts";
import {
	estimateFor,
	rowOf,
	SEED,
	setSeed,
	USER_TID,
	Z_50,
	Z_90,
	type TestPlayer,
} from "./testKit.ts";
import { type Scenario } from "./testVeterans.ts";

// What the UI does with the bounds of an estimate: it takes half their distance as the 90% half width and scales it to the 50% interval
const UI_HALF_WIDTH_RATIO = Z_50 / Z_90;

const SQRT_2 = Math.sqrt(2);

// Standard normal CDF from erf, to 1.5e-7 (Abramowitz and Stegun 7.1.26)
const erf = (x: number) => {
	const t = 1 / (1 + 0.3275911 * Math.abs(x));
	const poly =
		t *
		(0.254829592 +
			t *
				(-0.284496736 +
					t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
	return Math.sign(x) * (1 - poly * Math.exp(-x * x));
};

const normalCdf = (x: number) => 0.5 * (1 + erf(x / SQRT_2));

// A rating is a whole number and so is its estimate, so an error is too, and an interval from lo to hi holds the errors from est - hi to est - lo, which as a continuous error is everything from half a point below the first to half a point above the last.
const ratingChance = (est: number, sd: number, lo: number, hi: number) =>
	sd === 0
		? 1
		: normalCdf((est - lo + 0.5) / sd) - normalCdf((est - hi - 0.5) / sd);

const GRID_STEPS = 400;
const GRID_SIGMAS = 6;

// An ovr or a pot is a whole number that was rounded from a value that is not, for the truth and for the estimate. With the truth's fraction rho uniform on (-0.5, 0.5) and the error of the unrounded values delta, the error that is read is round(rho + delta), so it is inside [a, b] with the chance that rho lands in (a - 0.5 - delta, b + 0.5 - delta), averaged over delta. This is the expectation over a normal delta of the overlap of that range with (-0.5, 0.5), summed on a fine grid.
const roundedChance = (a: number, b: number, sd: number) => {
	if (sd === 0) {
		return a <= 0 && b >= 0 ? 1 : 0;
	}
	let total = 0;
	let weight = 0;
	for (let step = 0; step <= GRID_STEPS; step++) {
		const z = -GRID_SIGMAS + (2 * GRID_SIGMAS * step) / GRID_STEPS;
		const density = Math.exp((-z * z) / 2);
		const delta = z * sd;
		const low = Math.max(-0.5, a - 0.5 - delta);
		const high = Math.min(0.5, b + 0.5 - delta);
		total += density * Math.max(0, high - low);
		weight += density;
	}
	return total / weight;
};

const QUANTILE_SEARCH_STEPS = 40;

const quantileOfNormal = (share: number) => {
	let low = -GRID_SIGMAS - 2;
	let high = GRID_SIGMAS + 2;
	for (let step = 0; step < QUANTILE_SEARCH_STEPS; step++) {
		const middle = (low + high) / 2;
		if (normalCdf(middle) < share) {
			low = middle;
		} else {
			high = middle;
		}
	}
	return (low + high) / 2;
};

const DOUBLE_ROUNDING_DELTAS = 80;
const DELTA_QUANTILES = Array.from({ length: DOUBLE_ROUNDING_DELTAS }, (_, i) =>
	quantileOfNormal((i + 0.5) / DOUBLE_ROUNDING_DELTAS),
);
const SCALE_PERIOD = 4;
const DOUBLE_ROUNDING_FRACTIONS = 64;
const KICKER_SCALE = 0.75;

// Football rounds a kicker's or a punter's ovr twice, once as every position's and once after taking 0.75 of it, so a value x reads as round(0.75 * round(x)). The error that is read is that of the estimate x + delta against the truth x, averaged over delta normal, with its sd given in the units of the result and so divided by 0.75, and x anywhere in a period of the double rounding (4, which is three of its steps).
const doubleRoundedChance = (a: number, b: number, sd: number) => {
	const read = (x: number) => Math.round(KICKER_SCALE * Math.round(x));
	let total = 0;
	for (let i = 0; i < DOUBLE_ROUNDING_DELTAS; i++) {
		const delta = (sd * DELTA_QUANTILES[i]!) / KICKER_SCALE;
		for (let j = 0; j < DOUBLE_ROUNDING_FRACTIONS; j++) {
			const x = (SCALE_PERIOD * (j + 0.5)) / DOUBLE_ROUNDING_FRACTIONS;
			const error = read(x + delta) - read(x);
			total += error >= a && error <= b ? 1 : 0;
		}
	}
	return total / (DOUBLE_ROUNDING_DELTAS * DOUBLE_ROUNDING_FRACTIONS);
};

// A key of coverage, for the 90% interval or the 50% one the UI derives from it
type CoverageKey = `${string}:${"90" | "50"}`;

// How far coverage is from what the intervals declare, with how sure that is. A league's residual is the mean over its players of (inside - declared), because a department's lean is shared by every player it judges, so players of one league are not independent and leagues are.
export type CoverageResult = {
	hits: Record<string, number>;
	declared: Record<string, number>;
	standardError: Record<string, number>;
};

type Tally = { hit: number; declared: number; n: number };

// The same draws added up twice, by league and by the player whose truth was read. A pool with few players of a position is read again and again, and what it has of ovr fractions and slopes is then part of every league's result, so the number of players counts for the standard error as the number of leagues does.
type Tallies = { leagues: Tally[]; players: Map<TestPlayer, Tally> };

const add = (tally: Tally, inside: boolean, declared: number) => {
	tally.hit += inside ? 1 : 0;
	tally.declared += declared;
	tally.n += 1;
};

const addTo = (
	tallies: Map<CoverageKey, Tallies>,
	key: CoverageKey,
	draw: { league: number; source: TestPlayer },
	inside: boolean,
	declared: number,
) => {
	const entry = tallies.get(key) ?? { leagues: [], players: new Map() };
	const empty = () => ({ hit: 0, declared: 0, n: 0 });
	add((entry.leagues[draw.league] ??= empty()), inside, declared);
	const player = entry.players.get(draw.source) ?? empty();
	add(player, inside, declared);
	entry.players.set(draw.source, player);
	tallies.set(key, entry);
};

type Reading = {
	truth: number;
	est: number;
	sd: number;
	range: [number, number];

	// Whether the truth and the estimate were rounded from values that are not whole, as an ovr and a pot are
	rounded: boolean;

	// Whether it was rounded twice, as a kicker's or a punter's ovr is
	doubleRounded?: boolean;
};

// A bound of the rating scale holds every truth on its side, because no truth is beyond it, so an interval that reaches one is open there
const getChance = (reading: Reading, lo: number, hi: number) => {
	const low = lo <= MIN_RATING ? -Infinity : lo;
	const high = hi >= MAX_RATING ? Infinity : hi;
	if (!reading.rounded) {
		return ratingChance(reading.est, reading.sd, low, high);
	}
	const a = reading.est - high;
	const b = reading.est - low;
	return reading.doubleRounded
		? doubleRoundedChance(a, b, reading.sd)
		: roundedChance(a, b, reading.sd);
};

const tallyReading = (
	tallies: Map<CoverageKey, Tallies>,
	name: string,
	draw: { league: number; source: TestPlayer },
	reading: Reading,
) => {
	const { truth, est, range } = reading;
	const [lo, hi] = range;
	addTo(
		tallies,
		`${name}:90`,
		draw,
		truth >= lo && truth <= hi,
		getChance(reading, lo, hi),
	);
	const halfWidth = ((hi - lo) / 2) * UI_HALF_WIDTH_RATIO;
	const half = Math.floor(halfWidth);
	addTo(
		tallies,
		`${name}:50`,
		draw,
		Math.abs(est - truth) <= halfWidth,
		getChance(reading, est - half, est + half),
	);
};

const readingsOf = (
	p: TestPlayer,
	tid: number,
	keys: readonly string[],
	ovrPot: boolean,
) => {
	const est = estimateFor(p, tid, { full: true });
	const row = asRecord(rowOf(p));
	const readings: Record<string, Reading> = {};
	for (const key of keys) {
		const sd = est.sds[key]!;
		const value = est.ratings[key]!;
		readings[`rating ${key}`] = {
			truth: row[key]!,
			est: value,
			sd,
			range: getRange(value, Z_90 * sd),
			rounded: false,
		};
	}
	if (!ovrPot) {
		return readings;
	}
	const doubleRounded = rowOf(p).pos === "K" || rowOf(p).pos === "P";
	readings.ovr = {
		truth: rowOf(p).ovr,
		est: est.ovr,
		sd: est.ovrSd!,
		range: est.ovrRange!,
		rounded: true,
		doubleRounded,
	};
	if (est.potVisible && est.potSd !== undefined) {
		readings.pot = {
			truth: rowOf(p).pot,
			est: est.pot,
			sd: est.potSd,
			range: est.potRange!,
			rounded: true,
			doubleRounded,
		};
	}
	return readings;
};

const residualStandardError = (tallies: Tally[]) => {
	const residuals = tallies.map((t) => (t.hit - t.declared) / t.n);
	return Math.sqrt(variance(residuals) / tallies.length);
};

const summarize = (tallies: Map<CoverageKey, Tallies>): CoverageResult => {
	const result: CoverageResult = { hits: {}, declared: {}, standardError: {} };
	for (const [key, { leagues, players }] of tallies) {
		const rows = leagues.filter((league) => league !== undefined);
		result.hits[key] = mean(rows.map((l) => l.hit / l.n));
		result.declared[key] = mean(rows.map((l) => l.declared / l.n));
		result.standardError[key] = Math.max(
			residualStandardError(rows),
			residualStandardError([...players.values()]),
		);
	}
	return result;
};

// Where the truths come from, the one of league l that is the ith player of it
export type PlayerSource = (league: number, i: number) => TestPlayer;

// The leagues have the seeds the league of the test has plus their own number, so running the tests on another SCOUTING_TEST_SEED measures other leagues and not the same ones
const setLeagueSeed = (league: number) => {
	setSeed(SEED + league + 1);
};

// Coverage of the true ratings, ovr and pot by the intervals of the user's estimates, over many leagues. Whether an interval holds the truth is checked on its whole numbers against the whole number truth, and what it should hold is what its own sd declares, so rounding is part of what is measured.
export const measureCoverage = (
	scenario: Scenario,
	source: PlayerSource,
	options: {
		leagues: number;
		perLeague: number;
		keys: readonly string[];
		tid?: number;

		// Whether the ovr and the pot are measured as well as the ratings, which a player made up with ratings at one level is not measured for, because an estimate of ovr is brought back toward the players of his position and a made up player is not one of them
		ovrPot?: boolean;
	},
): CoverageResult => {
	const tid = options.tid ?? USER_TID;
	const tallies = new Map<CoverageKey, Tallies>();
	for (let league = 0; league < options.leagues; league++) {
		setLeagueSeed(league);
		for (let i = 1; i <= options.perLeague; i++) {
			const truth = source(league, i);
			const p = scenario.make(truth, i);
			for (const [name, reading] of Object.entries(
				readingsOf(p, tid, options.keys, options.ovrPot ?? true),
			)) {
				tallyReading(tallies, name, { league, source: truth }, reading);
			}
		}
	}
	setSeed(SEED);
	return summarize(tallies);
};

// The coverage of the 90% interval of every league on its own, with many players in each, to see how far a department's lean can take it in one league
export const measureLeagueCoverage = (
	scenario: Scenario,
	source: PlayerSource,
	options: { leagues: number; perLeague: number; keys: readonly string[] },
) => {
	const perLeague: Record<string, number[]> = {};
	for (let league = 0; league < options.leagues; league++) {
		setLeagueSeed(league);
		const hits: Record<string, number> = {};
		for (let i = 1; i <= options.perLeague; i++) {
			const p = scenario.make(source(league, i), i);
			for (const [name, { truth, range }] of Object.entries(
				readingsOf(p, USER_TID, options.keys, true),
			)) {
				hits[name] =
					(hits[name] ?? 0) + (truth >= range[0] && truth <= range[1] ? 1 : 0);
			}
		}
		for (const [name, total] of Object.entries(hits)) {
			(perLeague[name] ??= []).push(total / options.perLeague);
		}
	}
	setSeed(SEED);
	return perLeague;
};

export const percentile = (xs: readonly number[], share: number) => {
	const sorted = xs.toSorted((a, b) => a - b);
	return sorted[
		Math.min(sorted.length - 1, Math.floor(share * sorted.length))
	]!;
};
