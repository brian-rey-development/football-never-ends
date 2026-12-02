import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, assert, beforeEach, describe, test } from "vitest";
import { runJob, runPool, type OffCache, type PlayLeague } from "./jobs.ts";
import { hashSources } from "./offCache.ts";
import type { Job } from "./runArgs.ts";

const OFF: Job = {
	mode: "off",
	seed: 1,
	seasons: 10,
	scorecard: false,
	turnover: false,
};
const DRAWN: Job = {
	mode: "drawn",
	seed: 1,
	seasons: 10,
	scorecard: false,
	turnover: false,
};

let root: string;
let played: string[];

const put = async (path: string, content: string) => {
	await mkdir(dirname(join(root, path)), { recursive: true });
	await writeFile(join(root, path), content);
};

const play: PlayLeague = async (job, out) => {
	played.push(`${job.mode}-${job.seed}`);
	await mkdir(dirname(out), { recursive: true });
	await writeFile(
		out,
		JSON.stringify({ seed: job.seed, mode: job.mode, run: played.length }),
	);
	return 0;
};

const cacheNow = async (): Promise<OffCache> => ({
	dir: join(root, "cache"),
	sourceHash: await hashSources(root),
});

const fullCacheNow = async (): Promise<OffCache> => ({
	...(await cacheNow()),
	fullHash: await hashSources(root, true),
});

const results = () => join(root, "results");

beforeEach(async () => {
	root = await mkdtemp(join(tmpdir(), "gm-jobs-"));
	played = [];
	await put(
		"src/worker/core/executive/kernel/traits.ts",
		"export const K = 1;",
	);
	await put("src/worker/core/game/play.ts", "export const A = 1;");
});

afterEach(() => rm(root, { recursive: true, force: true }));

describe("runJob with the off cache", () => {
	test("plays an off league once and reuses it after an executive constant changes", async () => {
		const first = await runJob(OFF, results(), await cacheNow(), play);
		assert.isFalse(first.cached);
		await put(
			"src/worker/core/executive/kernel/traits.ts",
			"export const K = 2;",
		);
		const second = await runJob(OFF, results(), await cacheNow(), play);
		assert.isTrue(second.cached);
		assert.deepStrictEqual(played, ["off-1"]);
		const file = JSON.parse(
			await readFile(join(results(), "off-1.json"), "utf8"),
		);
		assert.strictEqual(file.run, 1);
	});

	test("plays the league again after an engine change", async () => {
		await runJob(OFF, results(), await cacheNow(), play);
		await put("src/worker/core/game/play.ts", "export const A = 2;");
		const second = await runJob(OFF, results(), await cacheNow(), play);
		assert.isFalse(second.cached);
		assert.deepStrictEqual(played, ["off-1", "off-1"]);
	});

	test("a scorecard round does not take a league played without its rows", async () => {
		const withRows = { ...OFF, scorecard: true };
		await runJob(OFF, results(), await cacheNow(), play);
		const first = await runJob(withRows, results(), await cacheNow(), play);
		assert.isFalse(first.cached);
		const again = await runJob(withRows, results(), await cacheNow(), play);
		assert.isTrue(again.cached);
		assert.isTrue(
			(await runJob(OFF, results(), await cacheNow(), play)).cached,
		);
		assert.strictEqual(played.length, 2);
	});

	test("a turnover round does not take a league played without GM changes", async () => {
		const withTurnover = { ...OFF, turnover: true };
		await runJob(OFF, results(), await cacheNow(), play);
		const first = await runJob(withTurnover, results(), await cacheNow(), play);
		assert.isFalse(first.cached);
		const again = await runJob(withTurnover, results(), await cacheNow(), play);
		assert.isTrue(again.cached);
		assert.isTrue(
			(await runJob(OFF, results(), await cacheNow(), play)).cached,
		);
		assert.strictEqual(played.length, 2);
	});

	test("never reuses a drawn league without a hash of every source", async () => {
		await runJob(DRAWN, results(), await cacheNow(), play);
		const second = await runJob(DRAWN, results(), await cacheNow(), play);
		assert.isFalse(second.cached);
		assert.deepStrictEqual(played, ["drawn-1", "drawn-1"]);
	});

	test("reuses a drawn league while no source changed and plays it again after an executive constant changes", async () => {
		await runJob(DRAWN, results(), await fullCacheNow(), play);
		const second = await runJob(DRAWN, results(), await fullCacheNow(), play);
		assert.isTrue(second.cached);
		await put(
			"src/worker/core/executive/kernel/traits.ts",
			"export const K = 2;",
		);
		const third = await runJob(DRAWN, results(), await fullCacheNow(), play);
		assert.isFalse(third.cached);
		assert.deepStrictEqual(played, ["drawn-1", "drawn-1"]);
	});

	test("a drawn league and an off league of the same seed never stand in for each other", async () => {
		await runJob(DRAWN, results(), await fullCacheNow(), play);
		const off = await runJob(OFF, results(), await fullCacheNow(), play);
		assert.isFalse(off.cached);
		const drawn = await runJob(DRAWN, results(), await fullCacheNow(), play);
		assert.isTrue(drawn.cached);
		const file = JSON.parse(
			await readFile(join(results(), "drawn-1.json"), "utf8"),
		);
		assert.strictEqual(file.mode, "drawn");
	});

	test("plays every time without a cache and does not store a failed league", async () => {
		await runJob(OFF, results(), undefined, play);
		await runJob(OFF, results(), undefined, play);
		assert.strictEqual(played.length, 2);
		const failing: PlayLeague = () => Promise.resolve(1);
		const cache = await cacheNow();
		assert.strictEqual((await runJob(OFF, results(), cache, failing)).code, 1);
		assert.isFalse((await runJob(OFF, results(), cache, play)).cached);
	});
});

describe("runPool", () => {
	test("runs every job once with at most the given number at a time", async () => {
		let active = 0;
		let peak = 0;
		const jobs = Array.from({ length: 7 }, (_, i) => ({
			...DRAWN,
			seed: i + 1,
		}));
		const outcomes = await runPool(
			jobs,
			3,
			async () => {
				active += 1;
				peak = Math.max(peak, active);
				await new Promise((done) => setTimeout(done, 5));
				active -= 1;
				return { code: 0, cached: false };
			},
			() => {},
		);
		assert.strictEqual(outcomes.length, 7);
		assert.strictEqual(peak, 3);
	});
});
