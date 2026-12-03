import { PLAYER } from "../../common/constants.ts";
import {
	RATINGS,
	DEFAULT_LEVEL,
	ovr as ovrFunction,
	getRatingLossChance,
	INJURY_RATING_LOSS_MAX,
} from "@fne/football";
import {
	SCOUTING_CONSTANTS,
	getInjurySeverity,
	type InjurySeverity,
	getSensitivity,
	isExactRating,
	getRatingGroup,
} from "@fne/football/scouting";
import type { PlayerRatings } from "@fne/football";
import { last } from "@fne/kernel";
import g from "../../worker/util/g.ts";
import develop from "../../worker/core/player/develop.ts";
import { developSeason } from "../../worker/core/player/developSeason.ts";
import generate from "../../worker/core/player/generate.ts";
import injury from "../../worker/core/player/injury.ts";
export const MEASURE_LAST_AGE = 40;
const MEASURE_START_AGE = 21;

const MEASURE_SEASON = 2016;

// developSeason keeps a rating that is under this low with chance 0.9, so what it changes by is limited by the rating and not by age. Those changes say little of how stale a reading of the ratings that matter is, and a position's low ratings are most of the ratings in a league, so only ratings at or above this are measured.
const MEASURE_MIN_RATING = 40;

// The mean and mean square of the points lost when an injury takes from ratings, drawn from 1 to INJURY_RATING_LOSS_MAX
const LOSS_MEAN = (INJURY_RATING_LOSS_MAX + 1) / 2;
const LOSS_MEAN_SQUARE =
	((INJURY_RATING_LOSS_MAX + 1) * (2 * INJURY_RATING_LOSS_MAX + 1)) / 6;

type Moments = { n: number; sum: number; sumSquares: number };
type RowRecord = Record<string, number>;

const makeCohort = (numPlayers: number) => {
	const rows: PlayerRatings[] = [];
	for (let i = 0; i < numPlayers; i++) {
		const p = generate(
			PLAYER.UNDRAFTED,
			MEASURE_START_AGE,
			MEASURE_SEASON,
			false,
		);
		develop(p, 0, false, DEFAULT_LEVEL, true);
		rows.push({ ...last(p.ratings) });
	}
	return rows;
};

const addMoment = (moments: Moments, change: number) => {
	moments.n += 1;
	moments.sum += change;
	moments.sumSquares += change * change;
};

const getMoments = (table: Map<string, Moments>, key: string) => {
	let moments = table.get(key);
	if (!moments) {
		moments = { n: 0, sum: 0, sumSquares: 0 };
		table.set(key, moments);
	}
	return moments;
};

const isMeasured = (row: RowRecord, key: string) =>
	!isExactRating(key) &&
	typeof row[key] === "number" &&
	row[key] >= MEASURE_MIN_RATING;

type SeasonMeasure = {
	moments: Map<string, Moments>;

	// How much the ovr of a player changed over the season
	ovr: Moments;

	// The sum over players of the squared sensitivity of ovr to each rating, by group
	squaredSensitivity: Map<string, number>;

	// How many players had a rating of each group measured, which is what the precision of its variance rests on, because the ratings of a player change together
	players: Map<string, number>;
};

const addSensitivities = (totals: Map<string, number>, row: PlayerRatings) => {
	const scratch = { ...row };
	for (const key of RATINGS) {
		if (isMeasured(row as unknown as RowRecord, key)) {
			const sensitivity = getSensitivity(
				scratch,
				key,
				SCOUTING_CONSTANTS.SENSITIVITY_STEP,
			);
			const group = getRatingGroup(key);
			totals.set(group, (totals.get(group) ?? 0) + sensitivity ** 2);
		}
	}
};

const developOneSeason = (
	rows: PlayerRatings[],
	age: number,
): SeasonMeasure => {
	const measure: SeasonMeasure = {
		moments: new Map<string, Moments>(),
		ovr: { n: 0, sum: 0, sumSquares: 0 },
		squaredSensitivity: new Map<string, number>(),
		players: new Map<string, number>(),
	};
	for (const row of rows) {
		const before = { ...row } as unknown as RowRecord;
		const ovrBefore = ovrFunction(row, row.pos);
		addSensitivities(measure.squaredSensitivity, row);
		developSeason(row, age, DEFAULT_LEVEL);
		addMoment(measure.ovr, ovrFunction(row, row.pos) - ovrBefore);
		const groups = new Set<string>();
		for (const key of RATINGS) {
			if (isMeasured(before, key)) {
				const change = (row as unknown as RowRecord)[key]! - before[key]!;
				addMoment(getMoments(measure.moments, key), change);
				groups.add(getRatingGroup(key));
			}
		}
		for (const group of groups) {
			measure.players.set(group, (measure.players.get(group) ?? 0) + 1);
		}
	}
	return measure;
};

// Variance of each rating's change about its own mean, pooled over the ratings of a group
const pool = (moments: Map<string, Moments>) => {
	const byGroup = new Map<string, { ss: number; df: number }>();
	for (const [key, { n, sum, sumSquares }] of moments) {
		const group = getRatingGroup(key);
		const entry = byGroup.get(group) ?? { ss: 0, df: 0 };
		entry.ss += sumSquares - (sum * sum) / n;
		entry.df += n - 1;
		byGroup.set(group, entry);
	}
	return new Map(
		[...byGroup].map(([group, { ss, df }]) => [group, ss / df] as const),
	);
};

const getVariance = ({ n, sum, sumSquares }: Moments) =>
	(sumSquares - (sum * sum) / n) / (n - 1);

// How much more the ovr of a player changes over a season than it would if his ratings changed independently, which is what a team's estimate of ovr assumes. They share the season's base change, so they move together.
const getSharedShockRatio = (
	measure: SeasonMeasure,
	variances: Map<string, number>,
) => {
	let independent = 0;
	for (const [group, total] of measure.squaredSensitivity) {
		independent += (total / measure.ovr.n) * (variances.get(group) ?? 0);
	}
	const ratio = getVariance(measure.ovr) / independent;
	return Number.isFinite(ratio) ? ratio : 1;
};

// An age that fewer players than this measured a group at says little of it, so it takes what the last age before it with enough players gave, and an age before the first of them takes the first
export const MIN_PLAYERS = 30;

const hasSupport = (players: number | undefined) =>
	players !== undefined && players >= MIN_PLAYERS;

const getSupportedVariances = (
	name: string,
	perAge: readonly Map<string, number>[],
	playersPerAge: readonly Map<string, number>[],
) => {
	const supported = perAge.map((variances, i) => {
		const variance = variances.get(name);
		return hasSupport(playersPerAge[i]?.get(name)) &&
			variance !== undefined &&
			Number.isFinite(variance)
			? variance
			: undefined;
	});
	const first = supported.find((variance) => variance !== undefined);
	if (first === undefined) {
		throw new Error(`No age has ${MIN_PLAYERS} players measuring ${name}`);
	}
	let latest = first;
	return supported.map((variance) => {
		latest = variance ?? latest;
		return latest;
	});
};

// How many players measured each group at each age, which is none for an age with no rating of the group high enough to be measured
const getCounts = (
	names: Iterable<string>,
	players: readonly Map<string, number>[],
) =>
	Object.fromEntries(
		[...names].map((name) => [
			name,
			players.map((counts) => counts.get(name) ?? 0),
		]),
	);

// What the game's own development does to a cohort of generated players, season by season. Q for an age is the variance of one season's change in a rating, which is how stale a reading of it is after a season. Players and ovrRatios are what the checks of the table read, and the generator does not. The ratio is how much the variance of a season's change in ovr is above what independent changes in the ratings would give.
export const measureAgeNoise = (numPlayers: number) => {
	const rows = makeCohort(numPlayers);
	const perAge: Map<string, number>[] = [];
	const playersPerAge: Map<string, number>[] = [];
	const ovrRatios: number[] = [];
	for (let age = MEASURE_START_AGE + 1; age <= MEASURE_LAST_AGE; age++) {
		const measure = developOneSeason(rows, age);
		const variances = pool(measure.moments);
		perAge.push(variances);
		playersPerAge.push(measure.players);
		ovrRatios.push(getSharedShockRatio(measure, variances));
	}
	const names = new Set(perAge.flatMap((variances) => [...variances.keys()]));
	return {
		firstAge: MEASURE_START_AGE + 1,
		groups: Object.fromEntries(
			[...names].map((name) => [
				name,
				getSupportedVariances(name, perAge, playersPerAge),
			]),
		),
		players: getCounts(names, playersPerAge),
		ovrRatios,
	};
};

// What an injury of each severity adds to a rating it can take points from, as the variance of the loss. An estimate is not moved by an injury it can't see, and like the change of a season it is the spread of the loss about its mean that is uncertainty. The points lost are drawn from 1 to INJURY_RATING_LOSS_MAX and the loss happens with a chance that rises with the games out.
export const measureInjuryNoise = (numSamples: number) => {
	const sums: Record<InjurySeverity, Moments> = {
		minor: { n: 0, sum: 0, sumSquares: 0 },
		moderate: { n: 0, sum: 0, sumSquares: 0 },
		significant: { n: 0, sum: 0, sumSquares: 0 },
	};
	for (let i = 0; i < numSamples; i++) {
		const { gamesRemaining } = injury(DEFAULT_LEVEL);
		const chance = getRatingLossChance(gamesRemaining);
		const moments = sums[getInjurySeverity(gamesRemaining, g.get("numGames"))];
		moments.n += 1;
		moments.sum += chance * LOSS_MEAN;
		moments.sumSquares += chance * LOSS_MEAN_SQUARE;
	}
	const variance = ({ n, sum, sumSquares }: Moments) =>
		n === 0 ? 0 : sumSquares / n - (sum / n) ** 2;
	return {
		minor: variance(sums.minor),
		moderate: variance(sums.moderate),
		significant: variance(sums.significant),
	};
};
