import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { median } from "@fne/kernel";
import { parseFingerprint } from "./gm-harness/neutralityParse.ts";
import { runProfile } from "./gm-harness/runProfile.ts";
import { withSimSlot } from "./lib/simSlots.ts";

const SEED = 1;
const SEASONS = 1;
const DEFAULT_RUNS = 3;
const BUILD_DIR = "build";
const INDEX_HTML = path.join(BUILD_DIR, "index.html");
const MS_PER_SECOND = 1000;
const TOTAL_PATTERN = /\[simProfile][^\n]* total=(\d+)ms/;
const CPU_PATTERN = /\[simProfile] cpu=(\d+)ms/;
const MODULEPRELOAD_PATTERN = /<link rel="modulepreload" href="\/([^"]+)">/g;
const THEME_CSS_PATTERN = /"\/(gen\/(?:light|dark)-[\da-f]+\.css)"/g;

type SimRun = { wallMs: number; cpuMs: number; fingerprint: string };

const readNumber = (output: string, pattern: RegExp) => {
	const match = pattern.exec(output);
	if (!match?.[1]) {
		throw new Error(`No ${pattern.source} line in the profile output`);
	}
	return Number(match[1]);
};

const runSim = async (): Promise<SimRun> => {
	const output = await withSimSlot(() =>
		runProfile({ seed: SEED, mode: "neutral", seasons: SEASONS }),
	);
	return {
		wallMs: readNumber(output, TOTAL_PATTERN),
		cpuMs: readNumber(output, CPU_PATTERN),
		fingerprint: parseFingerprint(output),
	};
};

// Sequential on purpose, so the runs do not compete with each other for the CPU
const runSims = async (count: number) => {
	const runs: SimRun[] = [];
	for (let i = 0; i < count; i += 1) {
		const run = await runSim();
		console.log(
			`sim run ${i + 1}/${count} wall=${run.wallMs}ms cpu=${run.cpuMs}ms fingerprint=${run.fingerprint}`,
		);
		runs.push(run);
	}
	return runs;
};

const run = (command: string, args: string[]) =>
	new Promise<number>((resolve, reject) => {
		const start = Date.now();
		const child = spawn(command, args, { stdio: "inherit" });
		child.on("error", reject);
		child.on("close", (code) => {
			if (code === 0) {
				resolve(Date.now() - start);
				return;
			}
			reject(new Error(`${command} ${args.join(" ")} exited with ${code}`));
		});
	});

const gzipBytes = async (file: string) =>
	gzipSync(await readFile(path.join(BUILD_DIR, file))).length;

const sumGzip = async (files: string[]) =>
	(await Promise.all(files.map(gzipBytes))).reduce((a, b) => a + b, 0);

// The entry scripts and their static imports are what index.html preloads, the theme sheet is one of the two the inline script picks
const measureBundle = async () => {
	await run("pnpm", ["run", "build"]);
	const html = await readFile(INDEX_HTML, "utf8");
	const scripts = [...html.matchAll(MODULEPRELOAD_PATTERN)].map((m) => m[1]!);
	const sheets = [...html.matchAll(THEME_CSS_PATTERN)].map((m) => m[1]!);
	const js = await Promise.all(
		scripts.map(async (file) => ({ file, gzip: await gzipBytes(file) })),
	);
	const css = await Promise.all(
		sheets.map(async (file) => ({ file, gzip: await gzipBytes(file) })),
	);
	return { js, jsGzip: await sumGzip(scripts), css };
};

const medianOf = (values: number[]) => Math.round(median(values) ?? 0);

const summarizeSims = (runs: SimRun[]) => ({
	seasons: SEASONS,
	seed: SEED,
	runs: runs.length,
	wallMsMedian: medianOf(runs.map((r) => r.wallMs)),
	cpuMsMedian: medianOf(runs.map((r) => r.cpuMs)),
	wallMs: runs.map((r) => r.wallMs),
	fingerprints: [...new Set(runs.map((r) => r.fingerprint))],
});

const readRuns = () => {
	const flag = process.argv.find((arg) => arg.startsWith("--runs="));
	return flag ? Number(flag.slice("--runs=".length)) : DEFAULT_RUNS;
};

// pnpm perf [--runs=N] [--tests] [--no-sim] [--no-bundle]: median wall and CPU time of a one-season seeded league, the gzip size of the initial bundle and, on demand, the fast test tier wall time
const main = async () => {
	const has = (flag: string) => process.argv.includes(flag);
	const sim = has("--no-sim")
		? undefined
		: summarizeSims(await runSims(readRuns()));
	const bundle = has("--no-bundle") ? undefined : await measureBundle();
	const testsMs = has("--tests")
		? await run("pnpm", ["run", "test:fast"])
		: undefined;
	const tests =
		testsMs === undefined
			? undefined
			: { fastTierSeconds: Math.round(testsMs / MS_PER_SECOND) };
	console.log(`perf ${JSON.stringify({ sim, bundle, tests }, null, "\t")}`);
};

await main();
