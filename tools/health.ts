import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs, type HealthArgs } from "./health/args.ts";
import { readCycles, readDependencyCounts } from "./health/external.ts";
import { measureEntries, scanFiles, type Measured } from "./health/measure.ts";
import {
	baselineSchema,
	describeViolation,
	findViolations,
	planUpdate,
	type Baseline,
	type Metrics,
	type SlowMetrics,
} from "./health/ratchet.ts";
import { formatReport } from "./health/report.ts";
import { measurePerf, measureTests } from "./health/slow.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const BASELINE_FILE = `${ROOT}/tools/health.baseline.json`;

const EMPTY_BASELINE: Baseline = {
	metrics: {},
	slow: {},
	allowances: [],
	oversizedFiles: [],
};

const readBaseline = (args: HealthArgs): Baseline => {
	if (existsSync(BASELINE_FILE)) {
		return baselineSchema.parse(
			JSON.parse(readFileSync(BASELINE_FILE, "utf8")),
		);
	}
	if (args.update) {
		return EMPTY_BASELINE;
	}
	throw new Error(
		"tools/health.baseline.json is missing, run pnpm health --update",
	);
};

const writeBaseline = (baseline: Baseline) =>
	writeFileSync(BASELINE_FILE, `${JSON.stringify(baseline, null, "\t")}\n`);

const measureSlow = async (args: HealthArgs): Promise<SlowMetrics> => ({
	...(args.tests ? await measureTests() : {}),
	...(args.perf ? await measurePerf() : {}),
});

const fail = (lines: string[]) => {
	console.error(lines.join("\n"));
	process.exitCode = 1;
};

type Run = {
	args: HealthArgs;
	baseline: Baseline;
	current: Metrics;
	measured: Measured;
	slow: SlowMetrics;
};

const check = ({ baseline, current, measured }: Run) => {
	const violations = findViolations(
		baseline.metrics,
		current,
		measured.contributors,
	);
	if (violations.length === 0) {
		console.log("✔ health within baseline");
		return;
	}
	fail([
		"",
		...violations.map(describeViolation),
		'x health ratchet failed. Fix the code, or run pnpm health --update --allow-increase="reason" when the growth is deliberate.',
	]);
};

const update = ({ args, baseline, current, measured, slow }: Run) => {
	const plan = planUpdate(
		baseline,
		current,
		measured.contributors,
		args.allowIncrease,
	);
	if (!plan.ok) {
		fail([plan.reason, ...plan.increases.map(describeViolation)]);
		return;
	}
	writeBaseline({
		...plan.baseline,
		slow: { ...baseline.slow, ...slow },
		oversizedFiles: measured.oversizedFiles.map((entry) => entry.file),
	});
	console.log("✔ tools/health.baseline.json updated");
};

const main = async () => {
	const args = parseArgs(process.argv.slice(2));
	const measured = measureEntries(scanFiles(ROOT));
	const current = {
		...measured.metrics,
		...readCycles(ROOT),
		...readDependencyCounts(ROOT),
	};
	const slow = await measureSlow(args);
	const baseline = readBaseline(args);
	const slowReport = { baseline: baseline.slow, current: slow };
	console.log(formatReport(baseline.metrics, current, slowReport));
	const run = { args, baseline, current, measured, slow };
	return args.update ? update(run) : check(run);
};

await main();
