import { meanCi95, mean, tertiles, welch } from "./stats.ts";
import {
	metricValue,
	traitValue,
	type GmRecord,
	type MetricName,
} from "./gmRecords.ts";

// A "report" row is measured and printed but never fails the gate. Rows with no status are gated.
export type GateStatus = "gated" | "report";

export type GateRow = {
	id: string;
	statement: string;
	pass: boolean;
	detail: string;
	status?: GateStatus;
};

export const countsTowardGate = (row: GateRow) =>
	(row.status ?? "gated") === "gated";

export const gateFailures = (rows: readonly GateRow[]) =>
	rows.filter((row) => countsTowardGate(row) && !row.pass);

const Z_ONE_SIDED = 1.645;
const Z_ARCHETYPE = 2;
const FIRSTS_RATIO = 2;

type Direction = "up" | "down";

type TertileRule =
	| { kind: "ratio" }
	| { kind: "z"; direction: Direction }
	| { kind: "intervals" };

type EffectExpectation = {
	id: string;
	statement: string;
	trait: string;
	metric: MetricName;
	rule: TertileRule;
	status?: GateStatus;
};

// The thresholds are fixed in the plan before any result exists. A change goes through the calibration task only. The rows the user moved to report after the step 3b calibration measure trade volume, or cap shares that the position levers cannot move enough to read.
export const EFFECT_EXPECTATIONS: EffectExpectation[] = [
	{
		id: "E1",
		statement:
			"top win-now tertile sends at least twice the firsts of the bottom",
		trait: "winNow",
		metric: "firstsSent",
		rule: { kind: "ratio" },
		status: "report",
	},
	{
		id: "E2a",
		statement: "top pick-value tertile sends fewer firsts",
		trait: "pickValue",
		metric: "firstsSent",
		rule: { kind: "z", direction: "down" },
		status: "report",
	},
	{
		id: "E2b",
		statement: "top pick-value tertile has a higher net of picks",
		trait: "pickValue",
		metric: "picksNet",
		rule: { kind: "z", direction: "up" },
		status: "report",
	},
	{
		id: "E3",
		statement: "top activity tertile makes more trades per season",
		trait: "activity",
		metric: "tradesPerSeason",
		rule: { kind: "intervals" },
	},
	{
		id: "E4",
		statement: "top cap discipline tertile keeps more cap room",
		trait: "capDiscipline",
		metric: "capRoomMean",
		rule: { kind: "z", direction: "up" },
	},
	{
		id: "E5-QB",
		statement: "top QB lean spends a larger cap share on QBs",
		trait: "positional.QB",
		metric: "capShareQB",
		rule: { kind: "z", direction: "up" },
		status: "report",
	},
	{
		id: "E5-OL",
		statement: "top OL lean spends a larger cap share on linemen",
		trait: "positional.OL",
		metric: "capShareOL",
		rule: { kind: "z", direction: "up" },
	},
	{
		id: "E5-DL",
		statement: "top DL lean spends a larger cap share on defensive linemen",
		trait: "positional.DL",
		metric: "capShareDL",
		rule: { kind: "z", direction: "up" },
		status: "report",
	},
	{
		id: "E6",
		statement: "top endowment tertile keeps more of its own draftees",
		trait: "endowment",
		metric: "ownDrafteesKept",
		rule: { kind: "z", direction: "up" },
	},
	{
		id: "E7",
		statement: "top win-now tertile drafts a larger share of 22 year olds",
		trait: "winNow",
		metric: "draftAge",
		rule: { kind: "z", direction: "up" },
	},
	{
		id: "E8",
		statement: "top win-now tertile acquires older players, signings counted",
		trait: "winNow",
		metric: "avgAgeAcquired",
		rule: { kind: "z", direction: "up" },
	},
	{
		id: "E9",
		statement: "top risk tertile signs longer contracts",
		trait: "riskTolerance",
		metric: "contractYears",
		rule: { kind: "z", direction: "up" },
	},
	{
		id: "E10",
		statement: "top cap discipline tertile pays less per signing",
		trait: "capDiscipline",
		metric: "avgSigningAmount",
		rule: { kind: "z", direction: "down" },
	},
	{
		id: "E11",
		statement: "top OL lean tertile has a larger OL share of its acquisitions",
		trait: "positional.OL",
		metric: "acquiredShareOL",
		rule: { kind: "z", direction: "up" },
	},
	{
		id: "E11-draft",
		statement: "top OL lean tertile drafts a larger share of linemen",
		trait: "positional.OL",
		metric: "draftShareOL",
		rule: { kind: "z", direction: "up" },
	},
	{
		id: "E12",
		statement: "top endowment tertile keeps more of its own draftees",
		trait: "endowment",
		metric: "ownDrafteesKept",
		rule: { kind: "z", direction: "up" },
	},
];

type ArchetypeExpectation = {
	archetype: string;
	metrics: { metric: MetricName; direction: Direction; status?: GateStatus }[];
};

const ARCHETYPE_EXPECTATIONS: ArchetypeExpectation[] = [
	{
		archetype: "gambler",
		metrics: [
			{ metric: "firstsSent", direction: "up", status: "report" },
			{ metric: "avgAgeAcquired", direction: "up" },
		],
	},
	{
		archetype: "draftBuilder",
		metrics: [
			{ metric: "firstsSent", direction: "down", status: "report" },
			{ metric: "tradesPerSeason", direction: "down" },
		],
	},
	{
		archetype: "accountant",
		metrics: [
			{ metric: "capRoomMean", direction: "up" },
			{ metric: "commitNext3", direction: "down" },
		],
	},
	{
		archetype: "traditionalist",
		metrics: [
			{ metric: "capShareFront", direction: "up", status: "report" },
			{ metric: "ownDrafteesKept", direction: "up" },
		],
	},
	{
		archetype: "opportunist",
		metrics: [
			{ metric: "tradesPerSeason", direction: "up" },
			{ metric: "ownDrafteesKept", direction: "down" },
		],
	},
];

const withMetric = (records: readonly GmRecord[], metric: MetricName) =>
	records.filter((record) => metricValue(record, metric) !== undefined);

const valuesOf = (records: readonly GmRecord[], metric: MetricName) =>
	records.map((record) => metricValue(record, metric)!);

const fmt = (x: number) => (Number.isFinite(x) ? x.toFixed(3) : String(x));

const tertileSamples = (
	records: readonly GmRecord[],
	{ trait, metric }: EffectExpectation,
) => {
	const usable = withMetric(records, metric);
	const split = tertiles(usable, (record) => traitValue(record.traits, trait));
	return {
		low: valuesOf(split.low, metric),
		high: valuesOf(split.high, metric),
	};
};

const judge = (rule: TertileRule, low: number[], high: number[]) => {
	const { z } = welch(high, low);
	const [meanLow, meanHigh] = [mean(low), mean(high)];
	if (rule.kind === "ratio") {
		const ratio =
			meanLow === 0 ? (meanHigh > 0 ? Infinity : 0) : meanHigh / meanLow;
		return {
			pass: ratio >= FIRSTS_RATIO && z >= Z_ONE_SIDED,
			text: `ratio ${fmt(ratio)} z ${fmt(z)}`,
		};
	}
	if (rule.kind === "intervals") {
		const [lowCi, highCi] = [meanCi95(low), meanCi95(high)];
		return {
			pass: highCi.low > lowCi.high,
			text: `high ci [${fmt(highCi.low)}, ${fmt(highCi.high)}] low ci [${fmt(lowCi.low)}, ${fmt(lowCi.high)}]`,
		};
	}
	const pass = rule.direction === "up" ? z >= Z_ONE_SIDED : z <= -Z_ONE_SIDED;
	return { pass, text: `z ${fmt(z)}` };
};

const evaluateTraitEffect = (
	records: readonly GmRecord[],
	expectation: EffectExpectation,
): GateRow => {
	const { id, statement, metric, status } = expectation;
	const { low, high } = tertileSamples(records, expectation);
	const verdict = judge(expectation.rule, low, high);
	return {
		id,
		statement,
		pass: verdict.pass,
		status,
		detail: `${metric} low ${fmt(mean(low))} high ${fmt(mean(high))} n ${low.length}+${high.length}, ${verdict.text}`,
	};
};

export const evaluateTraitEffects = (records: readonly GmRecord[]): GateRow[] =>
	EFFECT_EXPECTATIONS.map((expectation) =>
		evaluateTraitEffect(records, expectation),
	);

const evaluateArchetypeEffects = (records: readonly GmRecord[]): GateRow[] =>
	ARCHETYPE_EXPECTATIONS.flatMap(({ archetype, metrics }) =>
		metrics.map(({ metric, direction, status }) => {
			const usable = withMetric(records, metric);
			const own = valuesOf(
				usable.filter((r) => r.archetype === archetype),
				metric,
			);
			const rest = valuesOf(
				usable.filter((r) => r.archetype !== archetype),
				metric,
			);
			const { z } = welch(own, rest);
			const pass = direction === "up" ? z >= Z_ARCHETYPE : z <= -Z_ARCHETYPE;
			return {
				id: `${archetype}:${metric}`,
				statement: `${archetype} ${metric} ${direction}`,
				pass,
				status,
				detail: `own ${fmt(mean(own))} rest ${fmt(mean(rest))} z ${fmt(z)} n ${own.length}/${rest.length}`,
			};
		}),
	);

export const evaluateEffect = (records: readonly GmRecord[]) => [
	...evaluateTraitEffects(records),
	...evaluateArchetypeEffects(records),
];

const tagOf = (row: GateRow) => {
	const verdict = row.pass ? "PASS" : "FAIL";
	return row.status === "report" ? `REPORT ${verdict}` : verdict;
};

export const formatRows = (rows: readonly GateRow[]) =>
	rows.map((row) => `${tagOf(row)} ${row.id} ${row.detail}`).join("\n");
