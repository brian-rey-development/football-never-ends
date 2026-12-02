import { spawn } from "node:child_process";
import { mkdir, readdir } from "node:fs/promises";
import { availableParallelism, loadavg } from "node:os";
import { resolve } from "node:path";
import {
	runJob,
	runPool,
	type OffCache,
	type Outcome,
	type PlayLeague,
} from "./jobs.ts";
import { defaultCacheDir, hashSources } from "./offCache.ts";
import { withSimSlot } from "../lib/simSlots.ts";
import {
	autoJobs,
	parseRunArgs,
	planJobs,
	resultFileName,
	type Job,
	type RunArgs,
} from "./runArgs.ts";

const FULL_DIR = "tools/gm-harness/results";
const FAST_DIR = "tools/gm-harness/results-fast";
const LEAGUE_TEST = "src/test/harness/leagueRun.test.ts";
const CENSUS_TEST = "src/test/harness/census.modes.test.ts";
const GATE_TESTS = [
	"src/test/harness/effect.test.ts",
	"src/test/harness/discoverability.test.ts",
	"src/test/harness/balance.test.ts",
	"src/test/harness/stress.test.ts",
	"src/test/harness/gmTrades.test.ts",
	"src/test/harness/strategy.test.ts",
];

const runVitest = (
	files: string[],
	env: Record<string, string>,
	echo = false,
) =>
	new Promise<number>((resolveExit, reject) => {
		const child = spawn(
			"pnpm",
			[
				"exec",
				"vitest",
				"--run",
				"--project",
				"football",
				"--silent=false",
				...files,
			],
			{ env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] },
		);
		let output = "";
		child.stdout.on("data", (chunk: Buffer) => (output += chunk.toString()));
		child.stderr.on("data", (chunk: Buffer) => (output += chunk.toString()));
		child.on("error", reject);
		child.on("close", (code) => {
			if (code !== 0 || echo) {
				console.log(output);
			}
			resolveExit(code ?? 1);
		});
	});

const SLOT_OPTIONS = {
	onWait: () =>
		console.log("waiting for a simulation slot, other sessions hold them all"),
};

// The slot is shared by every session on the machine and taken only for a league that is really played, never for a cached one
const playLeague: PlayLeague = (job, out) =>
	withSimSlot(
		() =>
			runVitest([LEAGUE_TEST], {
				GM_HARNESS_OUT: out,
				GM_SEED: String(job.seed),
				GM_SEASONS: String(job.seasons),
				GM_MODE: job.mode,
				GM_SCORECARD: job.scorecard ? "1" : "",
				GM_TURNOVER: job.turnover ? "1" : "",
			}),
		SLOT_OPTIONS,
	);

const report = (job: Job, outcome: Outcome, seconds: number) =>
	console.log(
		`${job.mode}-${job.seed} ${seconds}s exit ${outcome.code}${outcome.cached ? " cached" : ""}`,
	);

const loadCache = async (args: RunArgs): Promise<OffCache | undefined> => {
	if (!args.cache) {
		return undefined;
	}
	const [sourceHash, fullHash] = await Promise.all([
		hashSources("."),
		hashSources(".", true),
	]);
	return { dir: defaultCacheDir(), sourceHash, fullHash };
};

// The gates read every result file in the folder, so a file left from another round would be counted
const warnAboutLeftovers = async (dir: string, jobs: Job[]) => {
	const planned = new Set(
		jobs.map((job) => resultFileName(job.mode, job.seed)),
	);
	const left = (await readdir(dir)).filter(
		(name) => name.endsWith(".json") && !planned.has(name),
	);
	if (left.length > 0) {
		console.log(
			`${left.length} result files from an earlier round are in ${dir} and the gates will read them: ${left.join(", ")}`,
		);
	}
};

const poolSize = (args: RunArgs) =>
	args.jobs ?? autoJobs(availableParallelism(), loadavg()[0] ?? 0);

const summarize = (jobs: Job[], outcomes: Outcome[], started: number) => {
	const failures = outcomes.filter((outcome) => outcome.code !== 0).length;
	const cached = outcomes.filter((outcome) => outcome.cached).length;
	console.log(
		`${jobs.length} runs, ${cached} cached, ${failures} failed, wall ${Math.round((Date.now() - started) / 1000)}s`,
	);
	return failures;
};

const main = async (args: RunArgs) => {
	const resultsDir = resolve(args.out ?? (args.fast ? FAST_DIR : FULL_DIR));
	if (args.census) {
		return runVitest([CENSUS_TEST], { GM_HARNESS_RESULTS: resultsDir }, true);
	}
	await mkdir(resultsDir, { recursive: true });
	const jobs = planJobs(args);
	await warnAboutLeftovers(resultsDir, jobs);
	const started = Date.now();
	const limit = poolSize(args);
	console.log(
		`${jobs.length} leagues, ${limit} at a time${args.fast ? ", fast profile" : ""}`,
	);
	const cache = await loadCache(args);
	const outcomes = await runPool(
		jobs,
		limit,
		(job) => runJob(job, resultsDir, cache, playLeague),
		report,
	);
	if (summarize(jobs, outcomes, started) > 0) {
		return 1;
	}
	return args.skipGates
		? 0
		: runVitest(GATE_TESTS, {
				GM_HARNESS_RESULTS: resultsDir,
				GM_HARNESS_PROFILE: args.fast ? "fast" : "full",
			});
};

process.exit(await main(parseRunArgs(process.argv.slice(2))));
