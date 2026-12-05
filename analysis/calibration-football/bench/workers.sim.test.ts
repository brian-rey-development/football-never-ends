import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { mergeSlices } from "./merge.ts";
import { runTasks, workerCount } from "./pool.ts";
import type { SliceResult, Task } from "./protocol.ts";
import { planSlices, rosterSeed } from "./slicePlan.ts";

const SEED = 3;
const GAMES = 16;
const GAMES_PER_SLICE = 4;
const TEST_TIMEOUT_MS = 120 * 1000;

let dir = "";
let rosterFile = "";

beforeAll(async () => {
	dir = await mkdtemp(path.join(tmpdir(), "fne-bench-workers-"));
	rosterFile = path.join(dir, "rosters-0.json");
	await runTasks(
		[{ kind: "rosters", seed: rosterSeed(SEED, 0), file: rosterFile }],
		1,
	);
}, TEST_TIMEOUT_MS);

afterAll(async () => {
	await rm(dir, { recursive: true, force: true });
});

const sliceTasks = (): Task[] =>
	planSlices({ games: GAMES, seed: SEED, gamesPerSlice: GAMES_PER_SLICE }).map(
		(s) => ({
			kind: "slice",
			index: s.index,
			seed: s.seed,
			rosterFile,
			podTids: s.podTids,
			games: s.games,
		}),
	);

const play = async (workers: number): Promise<SliceResult> => {
	const results = await runTasks(sliceTasks(), workers);
	return mergeSlices(results.flatMap((r) => (r === null ? [] : [r])));
};

const digest = (result: SliceResult) =>
	JSON.stringify(result, (_key, value: unknown) =>
		value instanceof Map ? [...value] : value,
	);

describe("the worker pool", () => {
	test(
		"one worker and four workers merge to the same games",
		{ timeout: TEST_TIMEOUT_MS },
		async () => {
			const single = await play(1);
			const four = await play(4);
			assert.strictEqual(single.gameIds.length, GAMES);
			assert.isAbove(single.plays.length, GAMES * 50);
			assert.strictEqual(digest(four), digest(single));
		},
	);

	test(
		"slices are independent, so a slice alone gives what it gave among the others",
		{ timeout: TEST_TIMEOUT_MS },
		async () => {
			const all = await runTasks(sliceTasks(), 2);
			const [last] = await runTasks(sliceTasks().slice(-1), 1);
			assert.strictEqual(digest(last!), digest(all.at(-1)!));
		},
	);

	test("the worker count is capped by the environment and never below one", () => {
		assert.strictEqual(workerCount("1"), 1);
		assert.isAtLeast(workerCount(undefined), 1);
		assert.throws(() => workerCount("0"), /BENCH_WORKERS/);
	});
});
