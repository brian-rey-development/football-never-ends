import {
	type EvidenceKey,
	type EvidenceMetric,
} from "../../common/executiveEvidenceTypes.ts";
import { EVIDENCE_KEYS } from "../../common/executiveEvidenceKeys.ts";
import { traitValue } from "./gmRecords.ts";
import type { GateRow, GateStatus } from "./effectGate.ts";
import { isEvidenceMetric, type MetricKey } from "./metricKeys.ts";
import type { RunResult } from "./runResult.ts";
import { fisherCi95, nearestCentroid, pearson } from "./stats.ts";
import { withLeaguePercentiles } from "../../worker/core/executive/testing/internals.ts";

const MIN_BASE = 2;
const MIN_R = 0.5;
const NEUTRAL_PERCENTILE = 50;
export const GATE_SEASON = "3";
const REPORT_SEASONS = ["3", "5", "10"];
const MIN_TOP1 = 0.4;
const MIN_TOP2 = 0.7;
const MAX_DROP = 0.05;

export type Pair = {
	trait: string;
	metric: MetricKey;
	sign: 1 | -1;
	status: Extract<GateStatus, "gated" | "report">;
};

// Fixed in the plan before any result exists. Every pair started gated, and after the step 3b calibration the user moved to report every pair the three seasons of public evidence could not read (trade only pairs, positions, endowment, cap room, price) and kept the four that reach 0.5. The riskTolerance to avgAgeAcquired row is still expected to fail, because the AI to AI trades behind it use a quick calculator with no risk term (decision D3) and free agent signings carry the age signal of win-now. Risk reads through contractYears.
export const DISCOVERABILITY_PAIRS: Pair[] = [
	{ trait: "winNow", metric: "firstsSent", sign: 1, status: "report" },
	{ trait: "winNow", metric: "avgAgeAcquired", sign: 1, status: "gated" },
	{ trait: "pickValue", metric: "picksNet", sign: 1, status: "report" },
	{
		trait: "riskTolerance",
		metric: "avgAgeAcquired",
		sign: 1,
		status: "report",
	},
	{ trait: "positional.QB", metric: "capShareQB", sign: 1, status: "report" },
	{ trait: "positional.OL", metric: "capShareOL", sign: 1, status: "report" },
	{ trait: "positional.DL", metric: "capShareDL", sign: 1, status: "report" },
	{ trait: "capDiscipline", metric: "capRoom", sign: 1, status: "report" },
	{ trait: "capDiscipline", metric: "commitNext3", sign: -1, status: "report" },
	{ trait: "activity", metric: "tradesPerSeason", sign: 1, status: "report" },
	{ trait: "endowment", metric: "ownDrafteesKept", sign: 1, status: "report" },
	{ trait: "riskTolerance", metric: "contractYears", sign: 1, status: "gated" },
	{
		trait: "capDiscipline",
		metric: "contractYears",
		sign: -1,
		status: "gated",
	},
	{
		trait: "capDiscipline",
		metric: "avgSigningAmount",
		sign: -1,
		status: "report",
	},
	{ trait: "winNow", metric: "draftAge", sign: 1, status: "gated" },
	{
		trait: "positional.QB",
		metric: "acquiredShareQB",
		sign: 1,
		status: "report",
	},
	{
		trait: "positional.OL",
		metric: "acquiredShareOL",
		sign: 1,
		status: "report",
	},
	{
		trait: "positional.DL",
		metric: "acquiredShareDL",
		sign: 1,
		status: "report",
	},
];

const metricAt = (
	run: RunResult,
	season: string,
	tid: number,
	key: MetricKey,
) => run.evidence[season]?.[tid]?.find((metric) => metric.key === key);

const fmt = (x: number) => x.toFixed(3);

export const pairCorrelation = (
	runs: readonly RunResult[],
	{ trait, metric }: Pick<Pair, "trait" | "metric">,
	season = GATE_SEASON,
) => {
	const traits: number[] = [];
	const values: number[] = [];
	for (const run of runs) {
		for (const gm of run.gms) {
			const found = metricAt(run, season, gm.tid, metric);
			if (found && found.value !== null && found.base >= MIN_BASE) {
				traits.push(traitValue(gm.traits, trait));
				values.push(found.value);
			}
		}
	}
	const r = pearson(traits, values);
	return { r, ci: fisherCi95(r, traits.length), n: traits.length };
};

export const evaluatePairs = (
	runs: readonly RunResult[],
	season = GATE_SEASON,
	pairs: readonly Pair[] = DISCOVERABILITY_PAIRS,
): GateRow[] =>
	pairs.map((pair) => {
		const { r, ci, n } = pairCorrelation(runs, pair, season);
		return {
			id: `${pair.trait}:${pair.metric}`,
			statement: `${pair.trait} shows in ${pair.metric} (${pair.sign > 0 ? "+" : "-"})`,
			pass: pair.sign * r >= MIN_R,
			status: pair.status,
			detail: `r ${fmt(r)} ci [${fmt(ci.low)}, ${fmt(ci.high)}] n ${n}`,
		};
	});

type Sample = { label: string; x: number[] };

const percentileVector = (
	metrics: readonly { key: EvidenceKey; percentile: number | null }[],
) =>
	EVIDENCE_KEYS.map(
		(key) =>
			metrics.find((metric) => metric.key === key)?.percentile ??
			NEUTRAL_PERCENTILE,
	);

const samplesOf = (run: RunResult, season: string): Sample[] => {
	const byTeam = new Map<number, EvidenceMetric[]>(
		Object.entries(run.evidence[season] ?? {}).map(([tid, metrics]) => [
			Number(tid),
			metrics.filter(isEvidenceMetric),
		]),
	);
	const ranked = withLeaguePercentiles(byTeam);
	return run.gms.flatMap((gm) => {
		const metrics = ranked.get(gm.tid);
		return metrics
			? [{ label: gm.archetype, x: percentileVector(metrics) }]
			: [];
	});
};

export const archetypeAccuracy = (
	runs: readonly RunResult[],
	season: string,
) => {
	const samples = runs.flatMap((run) => samplesOf(run, season));
	const top1 = nearestCentroid(samples, { topK: 1 });
	const top2 = nearestCentroid(samples, { topK: 2 });
	return {
		top1: top1.accuracy,
		top2: top2.accuracy,
		confusion: top1.confusion,
		n: samples.length,
	};
};

const evaluateArchetype = (runs: readonly RunResult[]): GateRow[] => {
	const bySeason = Object.fromEntries(
		REPORT_SEASONS.map((season) => [season, archetypeAccuracy(runs, season)]),
	);
	const first = bySeason[GATE_SEASON]!;
	const last = bySeason[REPORT_SEASONS.at(-1)!]!;
	const report = REPORT_SEASONS.map(
		(s) =>
			`s${s} top1 ${fmt(bySeason[s]!.top1)} top2 ${fmt(bySeason[s]!.top2)}`,
	).join(", ");
	return [
		{
			id: "archetype:season3",
			statement: "the archetype is readable after three seasons",
			pass: first.top1 >= MIN_TOP1 && first.top2 >= MIN_TOP2,
			detail: `${report}, n ${first.n}`,
		},
		{
			id: "archetype:monotone",
			statement: "more evidence never makes a GM harder to read",
			pass:
				last.top1 >= first.top1 - MAX_DROP &&
				last.top2 >= first.top2 - MAX_DROP,
			detail: report,
		},
	];
};

export const evaluateDiscoverability = (runs: readonly RunResult[]) => [
	...evaluatePairs(runs),
	...evaluateArchetype(runs),
];
