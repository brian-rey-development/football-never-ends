import { clusteredMean, percent, spread } from "./stats.ts";
import type {
	Dataset,
	GameResult,
	Measurement,
	Metric,
	Play,
} from "./types.ts";

const ONE_SCORE_MARGIN = 8;
const BLOWOUT_MARGIN = 21;
const GROUP = "Game outcomes";

type TeamGameTotals = {
	team: string;
	plays: number;
	passYds: number;
	rushYds: number;
};

type Sample = { team: string; value: number };
type Measure = (samples: readonly Sample[]) => Measurement;

const teamGameTotals = (plays: readonly Play[]): TeamGameTotals[] => {
	const totals = new Map<string, TeamGameTotals>();
	for (const play of plays) {
		const row = totals.get(play.teamGame) ?? {
			team: play.team,
			plays: 0,
			passYds: 0,
			rushYds: 0,
		};
		row.plays += 1;
		row.passYds += play.kind === "pass" ? play.yds : 0;
		row.rushYds +=
			play.kind === "run" || play.kind === "scramble" ? play.yds : 0;
		totals.set(play.teamGame, row);
	}
	return [...totals.values()];
};

const teamScores = (games: readonly GameResult[]): Sample[] =>
	games.flatMap((g) => [
		{ team: g.teams[0], value: g.scores[0] },
		{ team: g.teams[1], value: g.scores[1] },
	]);

const margin = (g: GameResult) => Math.abs(g.scores[0] - g.scores[1]);

const averageOf: Measure = (samples) =>
	clusteredMean(
		samples,
		(s) => s.team,
		(s) => s.value,
	);

const spreadOf: Measure = (samples) => spread(samples.map((s) => s.value));

const teamGameMetric = (
	id: string,
	label: string,
	unit: Metric["unit"],
	pick: (t: TeamGameTotals) => number,
	measure: Measure,
): Metric => ({
	id,
	label,
	unit,
	group: GROUP,
	compute: ({ plays }) =>
		measure(
			teamGameTotals(plays).map((t) => ({ team: t.team, value: pick(t) })),
		),
});

const gameShareMetric = (
	id: string,
	label: string,
	test: (g: GameResult) => boolean,
): Metric => ({
	id,
	label,
	unit: "pct",
	group: GROUP,
	compute: ({ games }: Dataset) =>
		percent(games.filter(test).length, games.length),
});

const LATE_TRAILING_DEFICIT = 3;
const LATE_TRAILING_MINUTES = 2;
const FINAL_PERIOD = 4;

const isLateAndTrailing = (p: Play) =>
	p.quarter >= FINAL_PERIOD &&
	p.scoreDiff < -LATE_TRAILING_DEFICIT &&
	p.minutesLeft <= LATE_TRAILING_MINUTES;

// Scrimmage plays a team runs in the last two minutes of regulation or later while trailing by more than a field goal, per team game that reaches such a spot. It is a plain measure of the NFL, apart from the sim's needsTouchdown rule, which also covers an overtime second possession and scales with the quarter length
const lateTrailingPlays = (plays: readonly Play[]): Measurement =>
	averageOf(
		teamGameTotals(plays.filter(isLateAndTrailing)).map((t) => ({
			team: t.team,
			value: t.plays,
		})),
	);

export const GAME_METRICS: Metric[] = [
	{
		id: "late_trailing_plays",
		label:
			"Scrimmage plays per team game trailing by 4+ in the final two minutes",
		unit: "count",
		group: GROUP,
		compute: ({ plays }) => lateTrailingPlays(plays),
	},
	teamGameMetric(
		"plays_per_game",
		"Offensive plays per team per game",
		"count",
		(t) => t.plays,
		averageOf,
	),
	{
		id: "points_per_game",
		label: "Points per team per game",
		unit: "pts",
		group: "Scoring",
		compute: ({ games }) => averageOf(teamScores(games)),
	},
	{
		id: "points_sd",
		label: "SD of points per team game",
		unit: "pts",
		group: GROUP,
		compute: ({ games }) => spreadOf(teamScores(games)),
	},
	teamGameMetric(
		"pass_yds_per_game",
		"Passing yards per team game",
		"yds",
		(t) => t.passYds,
		averageOf,
	),
	teamGameMetric(
		"pass_yds_sd",
		"SD of passing yards per team game",
		"yds",
		(t) => t.passYds,
		spreadOf,
	),
	teamGameMetric(
		"rush_yds_per_game",
		"Rushing yards per team game (carries and scrambles)",
		"yds",
		(t) => t.rushYds,
		averageOf,
	),
	teamGameMetric(
		"rush_yds_sd",
		"SD of rushing yards per team game",
		"yds",
		(t) => t.rushYds,
		spreadOf,
	),
	{
		id: "nullified_snap_rate",
		label: "Snaps nullified by an accepted penalty",
		unit: "pct",
		group: GROUP,
		compute: ({ plays, nullifiedSnaps }) =>
			percent(nullifiedSnaps, nullifiedSnaps + plays.length),
	},
	gameShareMetric(
		"one_score_share",
		`One-score games (margin ${ONE_SCORE_MARGIN} or less)`,
		(g) => margin(g) <= ONE_SCORE_MARGIN,
	),
	gameShareMetric(
		"blowout_share",
		`Blowouts (margin ${BLOWOUT_MARGIN}+)`,
		(g) => margin(g) >= BLOWOUT_MARGIN,
	),
];
