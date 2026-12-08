import { mean, sampleSd } from "@fne/kernel";
import { SEASONS, readNflRows, seasonPath } from "./nflCache.ts";
import { REGULAR_SEASON } from "./nflRows.ts";
import type { RowReader } from "./rowReader.ts";
import { required } from "./stats.ts";
import { correlation } from "./teamAggressiveness.ts";

const COLUMNS = [
	"season_type",
	"qtr",
	"posteam",
	"defteam",
	"timeout",
	"timeout_team",
] as const;

// The quarters that end without a stoppage, which TIMEOUT_RATES holds as one period
const EARLY_QUARTERS = new Set([1, 3]);

type Row = RowReader<(typeof COLUMNS)[number]>;
type Counts = Map<string, number>;

const count = (r: Row, season: number, counts: Counts) => {
	for (const team of [r.text("posteam"), r.text("defteam")]) {
		const key = `${team}/${season}`;
		if (team !== "" && !counts.has(key)) {
			counts.set(key, 0);
		}
	}
	if (r.flag("timeout") && EARLY_QUARTERS.has(r.number("qtr") ?? 0)) {
		const key = `${r.text("timeout_team")}/${season}`;
		counts.set(key, (counts.get(key) ?? 0) + 1);
	}
};

const readCounts = async () => {
	const counts: Counts = new Map();
	for (const season of SEASONS) {
		for await (const row of readNflRows(seasonPath(season), COLUMNS)) {
			if (row.text("season_type") === REGULAR_SEASON) {
				count(row, season, counts);
			}
		}
	}
	return counts;
};

const nextSeasonCorrelation = (counts: Counts) => {
	const pairs = [...counts].flatMap(([key, own]) => {
		const [team, season] = key.split("/");
		const later = counts.get(`${team}/${Number(season) + 1}`);
		return later === undefined ? [] : [[own, later] as const];
	});
	return correlation(
		pairs.map(([a]) => a),
		pairs.map(([, b]) => b),
	);
};

// Spread between team seasons of timeouts called in the first and third quarters, as a share of the mean, once the spread a Poisson count has by chance (its mean) is removed
export const fitEarlyTimeoutSpread = async () => {
	const counts = await readCounts();
	const values = [...counts.values()];
	const average = required(mean(values), "mean early timeouts");
	const sd = required(sampleSd(values), "spread of early timeouts");
	const trueSd = Math.sqrt(Math.max(0, sd ** 2 - average));
	console.log(
		`Timeouts in the first and third quarters over ${values.length} team seasons: mean ${average.toFixed(2)}, true SD ${trueSd.toFixed(2)}, same team next season r ${nextSeasonCorrelation(counts).toFixed(3)}`,
	);
	return trueSd / average;
};
