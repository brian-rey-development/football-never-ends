import { passStateIndex } from "@fne/football/sim";
import { NFL_PERIODS, NFL_QUARTER_MINUTES } from "./constants.ts";
import { clusteredMean, clusteredShare } from "./stats.ts";
import type { Measurement, Metric, MetricUnit, Play } from "./types.ts";

const GROUP = "Late game passing";
const FINAL_QUARTER = NFL_PERIODS;
const BEFORE_HALF_QUARTER = NFL_PERIODS / 2;
const TWO_MINUTES = 2;
const HALF_MINUTE = 0.5;

type Spot = { id: string; label: string; test: (p: Play) => boolean };

const lastMinutes = (p: Play, quarter: number, minutes: number) =>
	p.quarter === quarter && p.minutesLeft <= minutes;

const SPOTS: Spot[] = [
	{
		id: "q4_trailing_2min",
		label: "a trailing offense in the last two minutes of the game",
		test: (p) => lastMinutes(p, FINAL_QUARTER, TWO_MINUTES) && p.scoreDiff < 0,
	},
	{
		id: "q4_trailing_30s",
		label: "a trailing offense in the last half minute of the game",
		test: (p) => lastMinutes(p, FINAL_QUARTER, HALF_MINUTE) && p.scoreDiff < 0,
	},
	{
		id: "q2_2min",
		label: "any offense in the last two minutes of the first half",
		test: (p) => lastMinutes(p, BEFORE_HALF_QUARTER, TWO_MINUTES),
	},
];

type Stat = {
	id: string;
	label: string;
	unit: MetricUnit;
	of: (attempts: readonly Play[]) => Measurement;
};

const byTeam = (p: Play) => p.team;

const hasAirYards = (p: Play): p is Play & { intendedYds: number } =>
	p.intendedYds !== undefined;

const STATS: Stat[] = [
	{
		id: "comp_pct",
		label: "Completion %",
		unit: "pct",
		of: (a) => clusteredShare(a, byTeam, (p) => p.complete),
	},
	{
		id: "air_yds",
		label: "Mean air yards",
		unit: "yds",
		of: (a) =>
			clusteredMean(a.filter(hasAirYards), byTeam, (p) => p.intendedYds),
	},
	{
		id: "int_rate",
		label: "Interception %",
		unit: "pct",
		of: (a) => clusteredShare(a, byTeam, (p) => p.interception),
	},
	{
		id: "yds_per_attempt",
		label: "Yards per attempt",
		unit: "yds",
		of: (a) => clusteredMean(a, byTeam, (p) => p.yds),
	},
];

const metricOf = (spot: Spot, stat: Stat): Metric => ({
	id: `late_pass_${spot.id}_${stat.id}`,
	label: `${stat.label} of ${spot.label}`,
	unit: stat.unit,
	group: GROUP,
	compute: ({ plays }) =>
		stat.of(plays.filter((p) => p.kind === "pass" && spot.test(p))),
});

const hasNoState = (p: Play) =>
	passStateIndex({
		quarter: p.quarter,
		numPeriods: NFL_PERIODS,
		minutesLeft: p.minutesLeft,
		quarterMinutes: NFL_QUARTER_MINUTES,
		scoreDiff: p.scoreDiff,
	}) === undefined;

// The completion rate of the passes that have no state, which is what COMPLETION_BASELINE is fitted to: the sim's rating terms and base curve alone, with no state shift, must reproduce it
export const COMPLETION_OUTSIDE_STATE_ID = "late_pass_outside_state_comp_pct";

export const outsideStatePasses = (plays: readonly Play[]) =>
	plays.filter((p) => p.kind === "pass" && hasNoState(p));

export const OUTSIDE_STATE_METRIC: Metric = {
	id: COMPLETION_OUTSIDE_STATE_ID,
	label: "Completion % of passes outside the last two minutes of a half",
	unit: "pct",
	group: GROUP,
	compute: ({ plays }) =>
		clusteredShare(outsideStatePasses(plays), byTeam, (p) => p.complete),
};

export const LATE_PASS_METRICS: Metric[] = [
	...SPOTS.flatMap((spot) => STATS.map((stat) => metricOf(spot, stat))),
	OUTSIDE_STATE_METRIC,
];
