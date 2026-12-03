import { makeSeededRandom, mean, sampleSd } from "@fne/kernel";
import { solveShift } from "./calibration.ts";
import { pearson } from "./stats.ts";

export type TeamSeason = {
	team: string;
	season: number;
	expected: readonly number[];
	goes: number;
};

export type TeamSpread = {
	teamSeasons: number;
	observedSd: number;
	noiseSd: number;
	trueSd: number;
	observedLagCorrelation: number;
	lagPairs: number;
	persistenceUncapped: number;
	persistence: number;
	observedLag2Correlation: number;
	lag2Pairs: number;
	persistenceLag2: number;
};

// Three seasons of data only bound the same-team correlation from below (about 0.6), and 1 would mean coaches never change
const MAX_PERSISTENCE = 0.9;
const CORRELATION_Z = 1.96;
const MIN_LAG_PAIRS = 4;

const noiseVariance = (expected: readonly number[]) =>
	1 / expected.reduce((sum, p) => sum + p * (1 - p), 0);

const defined = (value: number | null | undefined, label: string) => {
	if (value === null || value === undefined) {
		throw new Error(`Cannot compute ${label} from this few team seasons`);
	}
	return value;
};

const average = (values: readonly number[]) => defined(mean(values), "a mean");

const varianceOf = (values: readonly number[]) =>
	defined(sampleSd(values), "a spread") ** 2;

export const correlation = (xs: readonly number[], ys: readonly number[]) =>
	defined(pearson(xs, ys), "a correlation");

export const sdInterval = (sd: number, n: number) => {
	const half = (CORRELATION_Z * sd) / Math.sqrt(2 * (n - 1));
	return { low: sd - half, high: sd + half };
};

export const correlationInterval = (r: number, n: number) => {
	const z = Math.atanh(r);
	const half = CORRELATION_Z / Math.sqrt(n - 3);
	return { low: Math.tanh(z - half), high: Math.tanh(z + half) };
};

export const shiftsByTeamSeason = (teamSeasons: readonly TeamSeason[]) =>
	teamSeasons.map((ts) => ({
		...ts,
		shift: solveShift(ts.expected, ts.goes),
		noiseVar: noiseVariance(ts.expected),
	}));

type ShiftRow = ReturnType<typeof shiftsByTeamSeason>[number];

const pairsAtLag = (rows: readonly ShiftRow[], lag: number) => {
	const byKey = new Map(rows.map((r) => [`${r.team}/${r.season}`, r.shift]));
	return rows.flatMap((r) => {
		const later = byKey.get(`${r.team}/${r.season + lag}`);
		return later === undefined ? [] : [[r.shift, later] as const];
	});
};

const reliabilityOf = (rows: readonly ShiftRow[]) => {
	const observedVar = varianceOf(rows.map((r) => r.shift));
	const noiseVar = average(rows.map((r) => r.noiseVar));
	return Math.max(observedVar - noiseVar, 0) / observedVar;
};

// Correlation of the same team's value lag seasons apart, divided by the share of the observed variance that is signal, so sampling noise does not pull it down
const disattenuated = (rows: readonly ShiftRow[], lag: number) => {
	const pairs = pairsAtLag(rows, lag);
	const reliability = reliabilityOf(rows);
	return reliability === 0
		? 0
		: correlation(
				pairs.map((p) => p[0]),
				pairs.map((p) => p[1]),
			) / reliability;
};

const BOOTSTRAP_DRAWS = 2000;
const INTERVAL_TAIL = 0.025;

// Consecutive pairs share a season, so they are not independent. Resampling whole teams keeps each team's seasons together and gives an interval that accounts for that
export const persistenceIntervals = (
	teamSeasons: readonly TeamSeason[],
	lags: readonly number[],
	seed = 1,
) => {
	const rows = shiftsByTeamSeason(teamSeasons);
	const byTeam = Map.groupBy(rows, (r) => r.team);
	const teams = [...byTeam.keys()];
	const random = makeSeededRandom(seed);
	const draws = lags.map(() => [] as number[]);
	for (let i = 0; i < BOOTSTRAP_DRAWS; i += 1) {
		const sample = Array.from({ length: teams.length }, (_, k) => {
			const team = teams[Math.floor(random() * teams.length)];
			return (byTeam.get(team ?? "") ?? []).map((r) => ({
				...r,
				team: `${team}#${k}`,
			}));
		}).flat();
		lags.forEach((lag, index) => {
			draws[index]?.push(disattenuated(sample, lag));
		});
	}
	return draws.map((values) => {
		const sorted = [...values].sort((a, b) => a - b);
		return {
			low: sorted[Math.floor(INTERVAL_TAIL * sorted.length)] ?? 0,
			high: sorted[Math.floor((1 - INTERVAL_TAIL) * sorted.length)] ?? 0,
		};
	});
};

export const summarizeSpread = (
	teamSeasons: readonly TeamSeason[],
): TeamSpread => {
	const rows = shiftsByTeamSeason(teamSeasons);
	const observedVar = varianceOf(rows.map((r) => r.shift));
	const noiseVar = average(rows.map((r) => r.noiseVar));
	const pairs = pairsAtLag(rows, 1);
	const lag2 = pairsAtLag(rows, 2);
	const observed = correlation(
		pairs.map((p) => p[0]),
		pairs.map((p) => p[1]),
	);
	const observedLag2 =
		lag2.length >= MIN_LAG_PAIRS
			? correlation(
					lag2.map((p) => p[0]),
					lag2.map((p) => p[1]),
				)
			: Number.NaN;
	const persistenceUncapped = disattenuated(rows, 1);
	return {
		teamSeasons: rows.length,
		observedSd: Math.sqrt(observedVar),
		noiseSd: Math.sqrt(noiseVar),
		trueSd: Math.sqrt(Math.max(observedVar - noiseVar, 0)),
		observedLagCorrelation: observed,
		lagPairs: pairs.length,
		persistenceUncapped,
		persistence: Math.min(Math.max(persistenceUncapped, 0), MAX_PERSISTENCE),
		observedLag2Correlation: observedLag2,
		lag2Pairs: lag2.length,
		persistenceLag2: Number.isNaN(observedLag2)
			? Number.NaN
			: disattenuated(rows, 2),
	};
};
