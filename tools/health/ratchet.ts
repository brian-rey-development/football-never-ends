import * as z from "zod";

export type Metrics = Record<string, number>;
export type Contributor = { file: string; count: number };
export type Contributors = Record<string, readonly Contributor[]>;

export const SLOW_KEYS = [
	"fastTierSeconds",
	"simWallMs",
	"simCpuMs",
	"bundleJsGzipBytes",
	"bundleCssGzipBytes",
] as const;

const slowSchema = z.partialRecord(z.enum(SLOW_KEYS), z.number());

export const baselineSchema = z.object({
	metrics: z.record(z.string(), z.number()),
	slow: slowSchema,
	oversizedFiles: z.array(z.string()).default([]),
	allowances: z.array(
		z.object({
			metric: z.string(),
			from: z.number(),
			to: z.number(),
			reason: z.string(),
		}),
	),
});

export type Baseline = z.infer<typeof baselineSchema>;
export type SlowMetrics = z.infer<typeof slowSchema>;

export type Violation = {
	metric: string;
	baseline: number | undefined;
	value: number;
	top: readonly Contributor[];
};

const isUnrecorded = (baseline: Metrics, metric: string) =>
	!Object.hasOwn(baseline, metric);

// Size is recorded so the report shows where code lives, but a bug fix or a feature may add lines, so only quality metrics fail the gate
const RECORDED_ONLY_PREFIX = "lines.";

const isGated = (metric: string) => !metric.startsWith(RECORDED_ONLY_PREFIX);

const grew = (baseline: Metrics, metric: string, value: number) =>
	isGated(metric) &&
	(isUnrecorded(baseline, metric) || value > (baseline[metric] ?? 0));

export const findViolations = (
	baseline: Metrics,
	current: Metrics,
	contributors: Contributors,
): Violation[] =>
	Object.entries(current)
		.filter(([metric, value]) => grew(baseline, metric, value))
		.map(([metric, value]) => ({
			metric,
			baseline: baseline[metric],
			value,
			top: contributors[metric] ?? [],
		}));

export const describeViolation = (violation: Violation) => {
	const { metric, baseline, value, top } = violation;
	const was =
		baseline === undefined
			? "has no baseline, run pnpm health --update"
			: `grew from ${baseline} to ${value}`;
	const files = top.map((entry) => `${entry.file} (${entry.count})`);
	const biggest = files.length > 0 ? `. Biggest: ${files.join(", ")}` : "";
	return `${metric} ${was}${biggest}`;
};

export type UpdatePlan =
	| { ok: true; baseline: Baseline }
	| { ok: false; reason: string; increases: Violation[] };

const toAllowance = (reason: string) => (violation: Violation) => ({
	metric: violation.metric,
	from: violation.baseline ?? 0,
	to: violation.value,
	reason,
});

const sortedMetrics = (metrics: Metrics): Metrics =>
	Object.fromEntries(
		Object.entries(metrics).sort(([a], [b]) => a.localeCompare(b)),
	);

const raisedMetrics = (
	baseline: Metrics,
	current: Metrics,
	contributors: Contributors,
) =>
	findViolations(baseline, current, contributors).filter(
		(violation) => violation.baseline !== undefined,
	);

const applyUpdate = (
	baseline: Baseline,
	current: Metrics,
	allowances: Baseline["allowances"],
): Baseline => ({
	...baseline,
	metrics: sortedMetrics(current),
	allowances: [...baseline.allowances, ...allowances],
});

export const planUpdate = (
	baseline: Baseline,
	current: Metrics,
	contributors: Contributors,
	allowIncrease: string | undefined,
): UpdatePlan => {
	const increases = raisedMetrics(baseline.metrics, current, contributors);
	const reason = allowIncrease?.trim() ?? "";
	if (increases.length > 0 && reason === "") {
		return {
			ok: false,
			reason: "metrics would rise, pass --allow-increase with a reason",
			increases,
		};
	}
	const allowances = increases.map(toAllowance(reason));
	return { ok: true, baseline: applyUpdate(baseline, current, allowances) };
};
