import { assert, describe, test } from "vitest";
import {
	autoJobs,
	parseRunArgs,
	planJobs,
	resultFileName,
} from "../../../tools/gm-harness/runArgs.ts";

describe("parseRunArgs", () => {
	test("reads ranges, lists and the other flags", () => {
		assert.deepStrictEqual(
			parseRunArgs([
				"--seeds",
				"1-3",
				"--modes",
				"drawn,off",
				"--seasons",
				"4",
				"--jobs",
				"2",
			]),
			{
				seeds: [1, 2, 3],
				modes: ["drawn", "off"],
				seasons: 4,
				jobs: 2,
				skipGates: false,
				fast: false,
				stress: false,
				cache: true,
				out: undefined,
				census: false,
				scorecard: false,
				turnover: false,
			},
		);
		assert.deepStrictEqual(
			parseRunArgs(["--seeds", "2,5", "--skip-gates"]).seeds,
			[2, 5],
		);
		assert.isTrue(parseRunArgs(["--skip-gates"]).skipGates);
		assert.isTrue(parseRunArgs(["--census"]).census);
	});

	test("has defaults and rejects bad input", () => {
		const defaults = parseRunArgs([]);
		assert.deepStrictEqual(defaults.seeds, [1, 2, 3, 4, 5, 6]);
		assert.deepStrictEqual(defaults.modes, ["drawn", "off"]);
		assert.strictEqual(defaults.seasons, 10);
		assert.throws(() => parseRunArgs(["--modes", "weird"]), /mode/);
		assert.throws(() => parseRunArgs(["--seeds", "x"]), /seeds/);
		assert.throws(() => parseRunArgs(["--bogus"]), /--bogus/);
	});

	test("accepts the extreme stress mode but never defaults to it", () => {
		assert.deepStrictEqual(parseRunArgs(["--modes", "extreme"]).modes, [
			"extreme",
		]);
		assert.notInclude(parseRunArgs([]).modes, "extreme");
		assert.strictEqual(resultFileName("extreme", 2), "extreme-2.json");
	});

	test("names result files by mode and seed", () => {
		assert.strictEqual(resultFileName("drawn", 3), "drawn-3.json");
	});

	test("leaves the pool size to the machine unless it is given", () => {
		assert.isUndefined(parseRunArgs([]).jobs);
		assert.strictEqual(parseRunArgs(["--jobs", "3"]).jobs, 3);
	});

	test("fast plays short leagues unless the seasons are given", () => {
		assert.isTrue(parseRunArgs(["--fast"]).fast);
		assert.strictEqual(parseRunArgs(["--fast"]).seasons, 4);
		assert.strictEqual(parseRunArgs(["--fast", "--seasons", "3"]).seasons, 3);
		assert.strictEqual(parseRunArgs(["--seasons", "3", "--fast"]).seasons, 3);
		assert.isFalse(parseRunArgs([]).fast);
	});

	test("reads the cache switch and the output folder", () => {
		assert.isTrue(parseRunArgs([]).cache);
		assert.isFalse(parseRunArgs(["--no-cache"]).cache);
		assert.strictEqual(parseRunArgs(["--out", "/tmp/x"]).out, "/tmp/x");
		assert.throws(() => parseRunArgs(["--out"]), /--out/);
		assert.throws(() => parseRunArgs(["--out", "--fast"]), /--out/);
	});
});

describe("planJobs", () => {
	test("plays every seed in every mode at the asked length", () => {
		const jobs = planJobs(parseRunArgs(["--seeds", "1-2", "--seasons", "6"]));
		assert.deepStrictEqual(
			jobs.map((job) => `${job.mode}-${job.seed}-${job.seasons}`).sort(),
			["drawn-1-6", "drawn-2-6", "off-1-6", "off-2-6"],
		);
	});

	test("adds the stress leagues only when asked, and puts the longest first", () => {
		assert.notInclude(
			planJobs(parseRunArgs([])).map((job) => job.mode),
			"extreme",
		);
		const jobs = planJobs(parseRunArgs(["--stress"]));
		const extreme = jobs.filter((job) => job.mode === "extreme");
		assert.deepStrictEqual(
			extreme.map((job) => [job.seed, job.seasons]),
			[
				[1, 5],
				[2, 5],
				[3, 5],
			],
		);
		assert.strictEqual(jobs.length, 12 + 3);
		assert.strictEqual(jobs.at(-1)?.mode, "extreme");
	});

	test("only a scorecard round asks its leagues for the scorecard rows", () => {
		const asked = planJobs(parseRunArgs(["--scorecard", "--stress"]));
		assert.isTrue(
			asked.filter((job) => job.mode !== "extreme").every((j) => j.scorecard),
		);
		assert.isFalse(asked.some((j) => j.mode === "extreme" && j.scorecard));
		assert.isFalse(planJobs(parseRunArgs([])).some((job) => job.scorecard));
	});

	test("only a turnover round lets GMs leave, and never in the stress leagues", () => {
		const asked = planJobs(parseRunArgs(["--turnover", "--stress"]));
		assert.isTrue(
			asked.filter((job) => job.mode !== "extreme").every((j) => j.turnover),
		);
		assert.isFalse(asked.some((j) => j.mode === "extreme" && j.turnover));
		assert.isFalse(planJobs(parseRunArgs([])).some((job) => job.turnover));
	});

	test("does not add stress leagues on top of an explicit extreme mode", () => {
		const jobs = planJobs(
			parseRunArgs([
				"--modes",
				"extreme",
				"--seeds",
				"1-3",
				"--seasons",
				"5",
				"--stress",
			]),
		);
		assert.strictEqual(jobs.length, 3);
	});
});

describe("autoJobs", () => {
	test("takes the free cores between the old default and a cap", () => {
		assert.strictEqual(autoJobs(15, 12), 4);
		assert.strictEqual(autoJobs(15, 9), 6);
		assert.strictEqual(autoJobs(15, 1), 8);
		assert.strictEqual(autoJobs(4, 0), 4);
		assert.strictEqual(autoJobs(15, 40), 4);
	});
});
