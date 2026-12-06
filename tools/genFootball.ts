import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

// Runs every generator that writes into packages/football/src/generated, in dependency order. With --check it writes into a scratch directory instead and fails when any file differs from the committed one, or when a committed file has no generator. With --verify-inputs it only compares the input checksums in the committed headers with the local nflverse cache, which takes a second. The calibration generators need the nflverse files in analysis/calibration-football/.cache, which build-targets.ts downloads. The two scouting generators measure leagues the game creates, by running a test, so they take a few minutes.

const GENERATED_DIR = "packages/football/src/generated";
const CALIBRATION_DIR = "analysis/calibration-football";
const NFL_CACHE_DIR = `${CALIBRATION_DIR}/.cache`;
const SCOUTING_DIR = "tools/scouting";
// The scouting generators run the league through the worker, which imports the league schema that only exists after this
const PRE_TEST = "tools/pre-test.ts";
const DIR_ENV = "FNE_GENERATED_DIR";
const INCLUDE_FROZEN_FLAG = "--include-frozen";
const INPUT_CHECKSUM = /^\/\/ (\S+\.csv\.gz) sha256 ([\da-f]{64})$/gm;

type Generator = { script: string; output: string };

// build-pass-state.ts measures its shifts against the committed yardageFit.ts, and build-defense-fit.ts its run shifts through the run model that reads it, so build-yardage-fit.ts runs first when writing
const GENERATORS: readonly Generator[] = [
	{
		script: `${CALIBRATION_DIR}/build-yardage-fit.ts`,
		output: "yardageFit.ts",
	},
	{
		script: `${CALIBRATION_DIR}/build-defense-fit.ts`,
		output: "defenseFit.ts",
	},
	{ script: `${CALIBRATION_DIR}/build-pass-rates.ts`, output: "passRates.ts" },
	{
		script: `${CALIBRATION_DIR}/build-pass-state.ts`,
		output: "passStateFit.ts",
	},
	{
		script: `${CALIBRATION_DIR}/build-fourth-down-rates.ts`,
		output: "fourthDownRates.ts",
	},
	{ script: `${CALIBRATION_DIR}/build-clock-fit.ts`, output: "clockFit.ts" },
	{ script: `${CALIBRATION_DIR}/build-play-fit.ts`, output: "playFit.ts" },
	{
		script: `${CALIBRATION_DIR}/build-match-model.ts`,
		output: "matchModel.ts",
	},
	{
		script: `${CALIBRATION_DIR}/build-advanced-model.ts`,
		output: "advancedModel.ts",
	},
	{
		script: `${SCOUTING_DIR}/generatePrior.ts`,
		output: "scoutingPriorTable.ts",
	},
	{
		script: `${SCOUTING_DIR}/generateProcessNoise.ts`,
		output: "scoutingProcessNoiseTable.ts",
	},
];

// The committed prior was measured before later changes to player generation, and regenerating it moves the seeded league fingerprint, which this branch may not change. --check reports it without failing and a plain run skips it, until someone decides to recalibrate with --include-frozen
const FROZEN = new Set(["scoutingPriorTable.ts"]);

const run = (script: string, env: NodeJS.ProcessEnv) =>
	new Promise<void>((resolve, reject) => {
		const child = spawn(process.execPath, [script], {
			env,
			stdio: ["ignore", "inherit", "inherit"],
		});
		child.on("error", reject);
		child.on("exit", (code) =>
			code === 0
				? resolve()
				: reject(new Error(`${script} exited with ${code}`)),
		);
	});

// Every child is awaited before the scratch directory goes, and every failure is reported, not only the first
const runAll = async (env: NodeJS.ProcessEnv) => {
	const results = await Promise.allSettled(
		GENERATORS.map(({ script }) => run(script, env)),
	);
	const errors = results.flatMap((result) =>
		result.status === "rejected" ? [result.reason] : [],
	);
	if (errors.length > 0) {
		throw new AggregateError(errors, `${errors.length} generators failed`);
	}
};

const generatedFiles = async (dir: string) =>
	(await readdir(dir)).filter((name) => name.endsWith(".ts")).sort();

const isStale = async (scratch: string, name: string) => {
	const [fresh, committed] = await Promise.all([
		readFile(path.join(scratch, name), "utf8"),
		readFile(path.join(GENERATED_DIR, name), "utf8").catch(() => ""),
	]);
	return fresh !== committed;
};

const differences = async (scratch: string) => {
	const [expected, produced] = await Promise.all([
		generatedFiles(GENERATED_DIR),
		generatedFiles(scratch),
	]);
	const stale = await Promise.all(
		produced.map(async (name) =>
			(await isStale(scratch, name)) ? name : null,
		),
	);
	return {
		withoutGenerator: expected.filter((name) => !produced.includes(name)),
		changed: stale.filter((name) => name !== null),
	};
};

const report = (withoutGenerator: string[], changed: string[]) => {
	for (const name of withoutGenerator) {
		console.error(`x ${name} is committed but no generator writes it`);
	}
	for (const name of changed) {
		if (FROZEN.has(name)) {
			console.warn(
				`‼ ${name} is frozen and differs from what its generator writes now`,
			);
		} else {
			console.error(`x ${name} differs from what its generator writes now`);
		}
	}
	return withoutGenerator.length + changed.filter((n) => !FROZEN.has(n)).length;
};

const check = async () => {
	await run(PRE_TEST, process.env);
	const scratch = await mkdtemp(path.join(tmpdir(), "gen-football-"));
	try {
		await runAll({ ...process.env, [DIR_ENV]: scratch });
		const { withoutGenerator, changed } = await differences(scratch);
		const failed = report(withoutGenerator, changed) > 0;
		console.log(
			failed
				? "x gen:football --check failed"
				: "✔ generated files are up to date",
		);
		process.exitCode = failed ? 1 : 0;
	} finally {
		await rm(scratch, { recursive: true, force: true });
	}
};

const sha256 = async (file: string) =>
	createHash("sha256")
		.update(await readFile(file))
		.digest("hex");

const recordedInputs = async (name: string) => {
	const source = await readFile(path.join(GENERATED_DIR, name), "utf8");
	return [...source.matchAll(INPUT_CHECKSUM)].map(([, input, sum]) => ({
		input: input!,
		sum: sum!,
	}));
};

const cacheMissing = async (inputs: { input: string }[]) => {
	const present = new Set(await readdir(NFL_CACHE_DIR).catch(() => []));
	return inputs.filter(({ input }) => !present.has(input));
};

const mismatches = async (name: string) => {
	const inputs = await recordedInputs(name);
	const checked = await Promise.all(
		inputs.map(async ({ input, sum }) =>
			(await sha256(path.join(NFL_CACHE_DIR, input))) === sum ? null : input,
		),
	);
	return checked
		.filter((input) => input !== null)
		.map((i) => `${name} <- ${i}`);
};

// The headers name the exact input files, so a changed download shows here without rerunning any generator
const verifyInputs = async () => {
	const names = await generatedFiles(GENERATED_DIR);
	const inputs = (await Promise.all(names.map(recordedInputs))).flat();
	const missing = await cacheMissing(inputs);
	if (missing.length > 0) {
		console.log(
			`- gen:football --verify-inputs skipped, ${NFL_CACHE_DIR} lacks ${[...new Set(missing.map(({ input }) => input))].join(", ")}`,
		);
		return;
	}
	const stale = (await Promise.all(names.map(mismatches))).flat();
	for (const line of stale) {
		console.error(`x ${line} has a different sha256 than the header records`);
	}
	console.log(
		stale.length > 0
			? "x gen:football --verify-inputs failed"
			: "✔ generated headers match the cached inputs",
	);
	process.exitCode = stale.length > 0 ? 1 : 0;
};

const write = async (includeFrozen: boolean) => {
	await run(PRE_TEST, process.env);
	for (const { script, output } of GENERATORS) {
		if (FROZEN.has(output) && !includeFrozen) {
			console.warn(
				`‼ skipped ${output}, it is frozen (${INCLUDE_FROZEN_FLAG})`,
			);
			continue;
		}
		await run(script, process.env);
	}
};

const args = process.argv.slice(2);
if (args.includes("--check")) {
	await check();
} else if (args.includes("--verify-inputs")) {
	await verifyInputs();
} else {
	await write(args.includes(INCLUDE_FROZEN_FLAG));
}
