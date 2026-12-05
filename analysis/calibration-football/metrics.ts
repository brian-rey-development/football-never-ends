import { UNBOUNDED_TO_GO } from "./constants.ts";
import { FOURTH_DOWN_GROUP, FOURTH_DOWN_METRICS } from "./fourthDown.ts";
import { GAME_METRICS } from "./gameMetrics.ts";
import { LATE_METRICS } from "./lateMetrics.ts";
import { LATE_PASS_METRICS } from "./latePassMetrics.ts";
import { RED_ZONE_METRICS } from "./redZoneMetrics.ts";
import { computePlayerResults } from "./players.ts";
import { clusteredMean, clusteredShare } from "./stats.ts";
import type { Dataset, Metric, Play, Results } from "./types.ts";

const byTeam = (p: Play) => p.team;
const shareOf = (plays: readonly Play[], test: (p: Play) => boolean) =>
	clusteredShare(plays, byTeam, test);
const meanOf = (plays: readonly Play[], value: (p: Play) => number) =>
	clusteredMean(plays, byTeam, value);

const isDropback = (p: Play) => p.kind !== "run";
const isAttempt = (p: Play) => p.kind === "pass";
const isCarry = (p: Play) => p.kind === "run";
type Situation = { id: string; label: string } & (
	| { down: number; minToGo: number; maxToGo: number }
	| { down?: undefined }
);

const SITUATIONS: Situation[] = [
	{ id: "all", label: "Overall" },
	{ id: "1st_10", label: "1st and 10", down: 1, minToGo: 10, maxToGo: 10 },
	{ id: "2nd_1_3", label: "2nd and 1-3", down: 2, minToGo: 1, maxToGo: 3 },
	{
		id: "2nd_7p",
		label: "2nd and 7+",
		down: 2,
		minToGo: 7,
		maxToGo: UNBOUNDED_TO_GO,
	},
	{ id: "3rd_1_3", label: "3rd and 1-3", down: 3, minToGo: 1, maxToGo: 3 },
	{
		id: "3rd_7p",
		label: "3rd and 7+",
		down: 3,
		minToGo: 7,
		maxToGo: UNBOUNDED_TO_GO,
	},
];

const inSituation = (s: Situation, p: Play) =>
	s.down === undefined ||
	(p.down === s.down && p.toGo >= s.minToGo && p.toGo <= s.maxToGo);

type Bucket = { id: string; label: string; test: (yds: number) => boolean };

const DEPTH_BUCKETS: Bucket[] = [
	{ id: "behind_los", label: "behind LOS (<0)", test: (y) => y < 0 },
	{ id: "0_9", label: "0-9 yds", test: (y) => y >= 0 && y <= 9 },
	{ id: "10_19", label: "10-19 yds", test: (y) => y >= 10 && y <= 19 },
	{ id: "20p", label: "20+ yds", test: (y) => y >= 20 },
];

const CARRY_BUCKETS: Bucket[] = [
	{ id: "le0", label: "<=0 yds", test: (y) => y <= 0 },
	{ id: "1_3", label: "1-3 yds", test: (y) => y >= 1 && y <= 3 },
	{ id: "4_6", label: "4-6 yds", test: (y) => y >= 4 && y <= 6 },
	{ id: "7_9", label: "7-9 yds", test: (y) => y >= 7 && y <= 9 },
	{ id: "10_19", label: "10-19 yds", test: (y) => y >= 10 && y <= 19 },
	{ id: "20p", label: "20+ yds", test: (y) => y >= 20 },
];

const EXPLOSIVE_PASS_YDS = 20;
const EXPLOSIVE_RUN_YDS = 10;

const passRateMetric = (s: Situation): Metric => ({
	id: `pass_rate_${s.id}`,
	label: `Pass rate, ${s.label}`,
	unit: "pct",
	group: "Pass rate",
	compute: ({ plays }) => {
		const inSpot = plays.filter((p) => inSituation(s, p));
		return shareOf(inSpot, isDropback);
	},
});

const inDepth = (p: Play, test: (yds: number) => boolean) =>
	p.intendedYds !== undefined && test(p.intendedYds);

const completionMetric = (
	id: string,
	label: string,
	test?: (yds: number) => boolean,
): Metric => ({
	id: `comp_pct_${id}`,
	label: `Completion %, ${label}`,
	unit: "pct",
	group: "Completion",
	compute: ({ plays }) => {
		const attempts = plays.filter(
			(p) => isAttempt(p) && (test === undefined || inDepth(p, test)),
		);
		return shareOf(attempts, (p) => p.complete);
	},
});

const carryBucketMetric = (b: Bucket): Metric => ({
	id: `carry_share_${b.id}`,
	label: `Carries ${b.label}`,
	unit: "pct",
	group: "Carry distribution",
	compute: ({ plays }) => {
		const carries = plays.filter(isCarry);
		return shareOf(carries, (p) => b.test(p.yds));
	},
});

const kindRate = (plays: readonly Play[], kinds: readonly Play["kind"][]) => {
	const dropbacks = plays.filter(isDropback);
	return shareOf(dropbacks, (p) => kinds.includes(p.kind));
};

const passingMetrics: Metric[] = [
	{
		id: "yds_per_attempt",
		label: "Yards per pass attempt",
		unit: "yds",
		group: "Passing",
		compute: ({ plays }) => {
			const attempts = plays.filter(isAttempt);
			return meanOf(attempts, (p) => p.yds);
		},
	},
	{
		id: "yds_per_completion",
		label: "Yards per completion",
		unit: "yds",
		group: "Passing",
		compute: ({ plays }) => {
			const completions = plays.filter((p) => isAttempt(p) && p.complete);
			return meanOf(completions, (p) => p.yds);
		},
	},
	{
		id: "scramble_rate",
		label: "QB scrambles per dropback",
		unit: "pct",
		group: "Passing",
		compute: ({ plays }) => kindRate(plays, ["scramble"]),
	},
	{
		id: "sack_rate",
		label: "Sack rate (per dropback)",
		unit: "pct",
		group: "Passing",
		compute: ({ plays }) => kindRate(plays, ["sack"]),
	},
	{
		id: "aborted_rate",
		label: "Aborted dropbacks (QB fumble, no pass) per dropback",
		unit: "pct",
		group: "Passing",
		compute: ({ plays }) => kindRate(plays, ["aborted"]),
	},
	{
		id: "sack_or_aborted_rate",
		label: "Sacks plus aborted dropbacks per dropback",
		unit: "pct",
		group: "Passing",
		compute: ({ plays }) => kindRate(plays, ["sack", "aborted"]),
	},
	{
		id: "int_rate",
		label: "Interception rate (per attempt)",
		unit: "pct",
		group: "Passing",
		compute: ({ plays }) => {
			const attempts = plays.filter(isAttempt);
			return shareOf(attempts, (p) => p.interception);
		},
	},
];

const rushingMetrics: Metric[] = [
	{
		id: "yds_per_carry",
		label: "Yards per designed carry",
		unit: "yds",
		group: "Rushing",
		compute: ({ plays }) => {
			const carries = plays.filter(isCarry);
			return meanOf(carries, (p) => p.yds);
		},
	},
];

const explosiveMetrics: Metric[] = [
	{
		id: "explosive_pass_rate",
		label: `Explosive passes (${EXPLOSIVE_PASS_YDS}+ yd completions per attempt)`,
		unit: "pct",
		group: "Explosive",
		compute: ({ plays }) => {
			const attempts = plays.filter(isAttempt);
			return shareOf(
				attempts,
				(p) => p.complete && p.yds >= EXPLOSIVE_PASS_YDS,
			);
		},
	},
	{
		id: "explosive_run_rate",
		label: `Explosive runs (${EXPLOSIVE_RUN_YDS}+ yd carries per carry)`,
		unit: "pct",
		group: "Explosive",
		compute: ({ plays }) => {
			const carries = plays.filter(isCarry);
			return shareOf(carries, (p) => p.yds >= EXPLOSIVE_RUN_YDS);
		},
	},
];

const CORE_METRICS: Metric[] = [
	...SITUATIONS.map(passRateMetric),
	completionMetric("all", "overall"),
	...DEPTH_BUCKETS.map((b) => completionMetric(b.id, b.label, b.test)),
	...passingMetrics,
	...rushingMetrics,
	...CARRY_BUCKETS.map(carryBucketMetric),
	...explosiveMetrics,
	...GAME_METRICS,
	...LATE_METRICS,
	...LATE_PASS_METRICS,
	...RED_ZONE_METRICS,
];

export const METRICS: Metric[] = [...CORE_METRICS, ...FOURTH_DOWN_METRICS];

export const SUMMARY_METRICS = METRICS.filter(
	(m) => m.group !== FOURTH_DOWN_GROUP,
);

export const PASS_RATE_SITUATIONS = SITUATIONS.map((s) => ({
	id: `pass_rate_${s.id}`,
	label: s.label,
}));

export const COMPLETION_DEPTHS = [
	{ id: "comp_pct_all", label: "Overall" },
	...DEPTH_BUCKETS.map((b) => ({ id: `comp_pct_${b.id}`, label: b.label })),
];

export const CARRY_DISTRIBUTION = CARRY_BUCKETS.map((b) => ({
	id: `carry_share_${b.id}`,
	label: b.label,
}));

export const computeMetrics = (data: Dataset): Results["metrics"] =>
	Object.fromEntries(METRICS.map((m) => [m.id, m.compute(data)]));

export const compute = (data: Dataset): Results => ({
	metrics: computeMetrics(data),
	...computePlayerResults(data.plays),
});
