import { PLAYER } from "../../../../common/constants.ts";
import type { CareerStatsScaledOptions } from "../../../../common/types/playerFormat.ts";
import type {
	MaxStat,
	StatSums,
	StatsRow,
	StatsRowsSum,
	StatsSeasonType,
	StatValue,
	MergeStats,
} from "./types.ts";
import helpers from "../../../util/helpers.ts";
import stats from "../stats.ts";

export const weightByMinutes = new Set<string>();

// Keys of stats rows that are not stats, so they are not summed
export const notSummedKeys = new Set([
	"season",
	"tid",
	"yearsWithTeam",
	"jerseyNumber",
	"playoffs",
]);

// playoffs value of stats rows for each season type
export const playoffsValues = {
	regularSeason: false,
	playoffs: true,
	combined: "combined",
} as const;

// How a stat is combined when summing stats rows. Only "normal" and "byPos" stats are totals, the others are rates or single game values
type SumType = "max" | "byPos" | "lng" | "weightByMinutes" | "normal";

const getSumType = (attr: string): SumType => {
	if (attr.endsWith("Max")) {
		return "max";
	}
	if (stats.byPos?.includes(attr)) {
		return "byPos";
	}
	if (attr.endsWith("Lng")) {
		return "lng";
	}
	if (weightByMinutes.has(attr)) {
		return "weightByMinutes";
	}
	return "normal";
};

export const filterForCareerStats = (
	allStats: StatsRow[],
	seasonType: StatsSeasonType,
	mergeStats: MergeStats,
) => {
	return allStats.filter(
		(row) =>
			((row.playoffs === "combined" && seasonType === "combined") ||
				(row.playoffs === true && seasonType === "playoffs") ||
				(row.playoffs === false && seasonType === "regularSeason")) &&
			// Combined only has TOT, even for totAndTeams, so keep TOT combined rows
			(mergeStats !== "totAndTeams" ||
				row.playoffs === "combined" ||
				row.tid !== PLAYER.TOT),
	);
};

const sumByPos = (rows: StatsRow[], attr: string) => {
	const sums: (number | undefined)[] = [];
	for (const cs of rows) {
		const values = cs[attr] as (number | undefined)[];
		for (let i = 0; i < values.length; i++) {
			const arrayValue = values[i];
			if (arrayValue !== undefined) {
				sums[i] = (sums[i] ?? 0) + arrayValue;
			}
		}
	}
	return sums;
};

const maxStat = (rows: StatsRow[], attr: string) => {
	let best: MaxStat | null = null;
	for (const cs of rows) {
		const num = cs[attr] as [number, number] | null;
		if (num === null) {
			continue;
		}

		if (best === null || num[0] > best[0]) {
			best = [num[0], num[1], helpers.getAbbrev(cs.tid), cs.tid, cs.season];
		}
	}
	return best;
};

const sumTotals = (rows: StatsRow[], attr: string, weighted: boolean) => {
	let total = 0;
	for (const cs of rows) {
		const value = cs[attr] as number;
		total += weighted ? value * (cs.min as number) : value;
	}
	return total;
};

const longestStat = (rows: StatsRow[], attr: string) => {
	let longest = 0;
	for (const cs of rows) {
		const num = cs[attr] as number;
		longest = num > longest ? num : longest;
	}
	return longest;
};

/** Combines the values of one stat in several rows, in the way that fits the stat. Rows with no value for it are left out. */
const sumCareerStats = (careerStats: StatsRow[], attr: string) => {
	const rows = careerStats.filter((cs) => cs[attr] !== undefined);

	switch (getSumType(attr)) {
		case "max":
			return maxStat(rows, attr);
		case "byPos":
			return sumByPos(rows, attr);
		case "lng":
			return longestStat(rows, attr);
		case "weightByMinutes":
			return sumTotals(rows, attr, true);
		case "normal":
			return sumTotals(rows, attr, false);
	}
};

const getAttrsToSum = (statsRows: StatsRow[]) =>
	statsRows.length > 0 ? Object.keys(statsRows.at(-1)!) : [];

// Special case for some variables, weight by minutes
const divideByMinutes = (statSums: StatSums) => {
	for (const attr of weightByMinutes) {
		if (Object.hasOwn(statSums, attr)) {
			const min = statSums.min as number;
			statSums[attr] = min > 0 ? (statSums[attr] as number) / min : 0;
		}
	}
};

/** Sums the stats of several rows into one, leaving out the keys that are not stats. */
export const sumStats = (
	rowsToSum: StatsRow[],
	attrsFrom: StatsRow[] = rowsToSum,
) => {
	const statSums: StatSums = {};
	for (const attr of getAttrsToSum(attrsFrom)) {
		if (!notSummedKeys.has(attr)) {
			statSums[attr] = sumCareerStats(rowsToSum, attr);
		}
	}
	divideByMinutes(statSums);
	return statSums;
};

// Sums stats rows into one row of raw stats, like for career totals. playoffs has the same value as in the rows being summed
export const sumStatsRows = (
	rows: StatsRow[],
	playoffs: boolean | "combined",
): StatsRowsSum => ({ statSums: { playoffs, ...sumStats(rows) } });

// Raw stats rows with games played, grouped by team in order of each team's first row. Combined includes both regular season and playoffs rows.
export const groupRowsByTeam = (
	rows: StatsRow[],
	seasonType: StatsSeasonType,
) => {
	const rowsByTid = new Map<number, StatsRow[]>();
	for (const row of rows) {
		const seasonTypeMatches =
			seasonType === "combined" || row.playoffs === playoffsValues[seasonType];
		if (seasonTypeMatches && (row.gp as number) > 0) {
			rowsByTid.getOrInsert(row.tid, []).push(row);
		}
	}

	return Array.from(rowsByTid, ([tid, rows]) => ({ tid, rows }));
};

const scaleStat = (value: StatValue, scale: (value: number) => number) => {
	if (typeof value === "number") {
		return scale(value);
	}
	return Array.isArray(value)
		? (value as (number | undefined)[]).map((x) =>
				x === undefined ? undefined : scale(x),
			)
		: value;
};

// Totals that are whole numbers stay whole numbers, so derived stats like IP and W-L records still make sense.
const makeScaler = (factor: number) => (value: number) => {
	const scaled = value * factor;
	return Number.isInteger(value) ? Math.round(scaled) : scaled;
};

// With no games played, all the totals are 0 anyway
const getScaleFactor = (
	statSums: StatSums,
	{ gamesStats, fullSeasonGames }: CareerStatsScaledOptions,
) => {
	const games = Math.sumPrecise(
		gamesStats.map((stat) => (statSums[stat] as number | undefined) ?? 0),
	);
	return games === 0 ? 0 : fullSeasonGames / games;
};

const isScaled = (attr: string) => {
	const sumType = getSumType(attr);
	return (
		!notSummedKeys.has(attr) && (sumType === "normal" || sumType === "byPos")
	);
};

// Scales the totals in a sum of stats rows to a full season, leaving rates and single game values alone
export const scaleToFullSeason = (
	{ statSums }: StatsRowsSum,
	options: CareerStatsScaledOptions,
): StatsRowsSum => {
	const scale = makeScaler(getScaleFactor(statSums, options));
	const scaledStatSums: StatSums = { ...statSums };

	for (const [attr, value] of Object.entries(statSums)) {
		if (isScaled(attr)) {
			scaledStatSums[attr] = scaleStat(value, scale);
		}
	}

	return { statSums: scaledStatSums };
};
