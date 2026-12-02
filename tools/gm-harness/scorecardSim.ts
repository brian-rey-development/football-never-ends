import type {
	GameTuple,
	ScorecardData,
} from "../../src/test/harness/scorecardData.ts";
import {
	mean,
	sd,
	tCritical95,
	welchDf,
} from "../../src/test/harness/stats.ts";
import {
	FRONT_SEVEN,
	METRICS,
	leagueMetrics,
	type DraftPick,
	type Estimate,
	type Estimates,
	type Game,
	type LeagueTables,
	type MetricInfo,
	type PlayerSeason,
	type StatLine,
	type TeamSeason,
} from "./scorecardMetrics.ts";

// Sim side of the league scorecard: turns one league's result file into the rows the metrics read, and sets the leagues beside the NFL

export type SimRun = {
	seed: number;
	teamSeasons: {
		season: number;
		tid: number;
		won: number;
		lost: number;
		tied: number;
		madePlayoffs: boolean;
		wonTitle: boolean;
	}[];
	scorecard?: ScorecardData;
};

export type MarginFit = { intercept: number; slope: number };

const GROUP_OF: Record<string, string> = {
	QB: "QB",
	RB: "RB",
	WR: "WR",
	TE: "TE",
	OL: "OL",
	DL: FRONT_SEVEN,
	LB: FRONT_SEVEN,
	CB: "DB",
	S: "DB",
};
const OTHER_GROUP = "ST";

const isRegular = (game: GameTuple) => game[1] === 0;

// The sim has no betting line, so its posted line is fitted through its own games on the gap in the team rating the game stores before kickoff. The fit sees the games it is then read on, unlike a betting line, which is why the posted rows carry no verdict.
export const fitMargin = (games: readonly GameTuple[]): MarginFit => {
	const regular = games.filter(isRegular);
	const gaps = regular.map((game) => game[6] - game[7]);
	const margins = regular.map((game) => game[4] - game[5]);
	const gap = mean(gaps);
	const margin = mean(margins);
	let cross = 0;
	let square = 0;
	gaps.forEach((x, i) => {
		cross += (x - gap) * ((margins[i] ?? 0) - margin);
		square += (x - gap) ** 2;
	});
	const slope = square > 0 ? cross / square : 0;
	return { intercept: margin - slope * gap, slope };
};

const finalists = (games: readonly GameTuple[]) => {
	const last = new Map<number, GameTuple>();
	for (const game of games) {
		if (!isRegular(game)) {
			last.set(game[0], game);
		}
	}
	return new Set(
		[...last.values()].flatMap((game) => [
			`${game[0]}|${game[2]}`,
			`${game[0]}|${game[3]}`,
		]),
	);
};

const toTeamSeasons = (run: SimRun, games: readonly GameTuple[]) => {
	const inFinal = finalists(games);
	return run.teamSeasons.map((row): TeamSeason => ({
		season: row.season,
		team: String(row.tid),
		wins: row.won,
		losses: row.lost,
		ties: row.tied,
		playoffs: row.madePlayoffs,
		finalist: inFinal.has(`${row.season}|${row.tid}`),
		champion: row.wonTitle,
	}));
};

const toGames = (games: readonly GameTuple[], fit: MarginFit) =>
	games.filter(isRegular).map((game): Game => ({
		season: game[0],
		home: String(game[2]),
		away: String(game[3]),
		homePts: game[4],
		awayPts: game[5],
		posted: fit.intercept + fit.slope * (game[6] - game[7]),
	}));

const toStatLines = (data: ScorecardData) =>
	data.statLines.map((line): StatLine => ({
		id: String(line[0]),
		season: line[1],
		att: line[2],
		cmp: line[3],
		passYds: line[4],
		passTd: line[5],
		carries: line[6],
		rushYds: line[7],
		recYds: line[8],
		sacks: line[9],
	}));

// A drafted player's first season is the one after his draft
const toPlayerSeasons = (data: ScorecardData) => {
	const bio = new Map(data.players.map((p) => [p[0], p]));
	return data.playerSeasons.map((row): PlayerSeason => {
		const player = bio.get(row[0]);
		return {
			id: String(row[0]),
			season: row[1],
			group: GROUP_OF[row[2]] ?? OTHER_GROUP,
			age: row[1] - (player?.[1] ?? Number.NaN),
			entrySeason: (player?.[2] ?? Number.NaN) + 1,
			games: row[3],
			starts: row[4],
		};
	});
};

const toDraftPicks = (data: ScorecardData) =>
	data.players
		.filter((p) => p[3] > 0 && GROUP_OF[p[4]] !== undefined)
		.map((p): DraftPick => ({
			id: String(p[0]),
			firstSeason: p[2] + 1,
			round: p[3],
		}));

export const scorecardOf = (run: SimRun): ScorecardData => {
	if (!run.scorecard) {
		throw new Error(
			`The result of seed ${run.seed} has no scorecard rows, play it again with this branch`,
		);
	}
	return run.scorecard;
};

// firstSeason drops the seasons before it, which are the ones still shaped by the random players a new league starts with
export const toLeagueTables = (
	run: SimRun,
	fit: MarginFit,
	firstSeason: number,
): LeagueTables => {
	const data = scorecardOf(run);
	const from = <T extends { season: number }>(rows: T[]) =>
		rows.filter((row) => row.season >= firstSeason);
	return {
		teamSeasons: from(toTeamSeasons(run, data.games)),
		games: from(toGames(data.games, fit)),
		statLines: from(toStatLines(data)),
		playerSeasons: from(toPlayerSeasons(data)),
		draftPicks: toDraftPicks(data).filter(
			(pick) => pick.firstSeason >= firstSeason,
		),
	};
};

// Every row is read after its own warmup, so the league is measured once per distinct warmup and each row is taken from its own reading
export const measureLeague = (
	run: SimRun,
	fit: MarginFit,
	firstSeason: number,
): Estimates => {
	const readings = new Map<number, Estimates>();
	for (const { warmup } of METRICS) {
		if (!readings.has(warmup)) {
			const tables = toLeagueTables(run, fit, firstSeason + warmup);
			readings.set(warmup, leagueMetrics(tables));
		}
	}
	return Object.fromEntries(
		METRICS.flatMap(({ key, warmup }) => {
			const estimate = readings.get(warmup)?.[key];
			return estimate ? [[key, estimate]] : [];
		}),
	);
};

const MISSING: Estimate = {
	value: Number.NaN,
	se: Number.NaN,
	n: 0,
	df: Number.NaN,
};

// One value per league, so the standard error is the spread between leagues and not between the seasons of one, and its degrees of freedom are one less than the leagues
export const combineLeagues = (leagues: readonly Estimates[]): Estimates =>
	Object.fromEntries(
		METRICS.map(({ key }) => {
			const values = leagues
				.map((league) => league[key]?.value ?? Number.NaN)
				.filter((value) => Number.isFinite(value));
			const only = leagues[0]?.[key] ?? MISSING;
			const estimate: Estimate = {
				value: values.length > 0 ? mean(values) : Number.NaN,
				se: values.length > 1 ? sd(values) / Math.sqrt(values.length) : only.se,
				n: values.length,
				df: values.length > 1 ? values.length - 1 : only.df,
			};
			return [key, estimate];
		}),
	);

export type Status = "ok" | "low" | "high" | "n/a" | "info";

export type ScorecardRow = {
	key: string;
	label: string;
	digits: number;
	warmup: number;
	sim: number;
	simSe: number;
	nfl: number;
	nflLow: number;
	nflHigh: number;
	t: number;
	df: number;
	critical: number;
	status: Status;
};

const verdict = (t: number, critical: number): Status => {
	if (!Number.isFinite(t) || !Number.isFinite(critical)) {
		return "n/a";
	}
	if (Math.abs(t) < critical) {
		return "ok";
	}
	return t < 0 ? "low" : "high";
};

// t is the gap in standard errors of the difference. A handful of leagues gives a standard error that is itself uncertain, so the threshold is the 95 percent point of Student's t at the Welch degrees of freedom of the two sides, which is wider than the 1.96 of a normal.
const compareRow = (
	metric: MetricInfo,
	sim: Estimate,
	nfl: Estimate,
): ScorecardRow => {
	const t = (sim.value - nfl.value) / Math.hypot(sim.se, nfl.se);
	const df = welchDf(sim.se, sim.df, nfl.se, nfl.df);
	const critical = tCritical95(df);
	const half = tCritical95(nfl.df) * nfl.se;
	return {
		key: metric.key,
		label: metric.label,
		digits: metric.digits,
		warmup: metric.warmup,
		sim: sim.value,
		simSe: sim.se,
		nfl: nfl.value,
		nflLow: nfl.value - half,
		nflHigh: nfl.value + half,
		t,
		df,
		critical,
		status: metric.info ? "info" : verdict(t, critical),
	};
};

export const compare = (sim: Estimates, nfl: Estimates): ScorecardRow[] =>
	METRICS.map((metric) =>
		compareRow(metric, sim[metric.key] ?? MISSING, nfl[metric.key] ?? MISSING),
	);
