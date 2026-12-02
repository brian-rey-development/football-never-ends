import { resolve } from "node:path";
import { offCacheKey, restoreOffRun, storeOffRun } from "./offCache.ts";
import { resultFileName, type Job } from "./runArgs.ts";

// sourceHash leaves the executive code out and keys feature off leagues. fullHash covers it too and keys every other mode, which are only reused while no source file at all has changed.
export type OffCache = { dir: string; sourceHash: string; fullHash?: string };

export type Outcome = { code: number; cached: boolean };

// Plays one league and writes its result file, resolving to the exit code
export type PlayLeague = (job: Job, out: string) => Promise<number>;

// A feature off league survives changes to the executive code, because that code cannot change it. Any other league is reused only for the exact same sources, like a round repeated after a gate or a report changed.
export const runJob = async (
	job: Job,
	resultsDir: string,
	cache: OffCache | undefined,
	play: PlayLeague,
): Promise<Outcome> => {
	const out = resolve(resultsDir, resultFileName(job.mode, job.seed));
	const slot = {
		seed: job.seed,
		seasons: job.seasons,
		mode: job.mode,
		scorecard: job.scorecard,
		turnover: job.turnover,
	};
	const hash = job.mode === "off" ? cache?.sourceHash : cache?.fullHash;
	const key = hash ? offCacheKey(hash, slot) : undefined;
	if (cache && key && (await restoreOffRun(cache.dir, slot, key, out))) {
		return { code: 0, cached: true };
	}
	const code = await play(job, out);
	if (cache && key && code === 0) {
		await storeOffRun(cache.dir, slot, key, out);
	}
	return { code, cached: false };
};

export const runPool = async (
	jobs: Job[],
	limit: number,
	run: (job: Job) => Promise<Outcome>,
	onDone: (job: Job, outcome: Outcome, seconds: number) => void,
) => {
	const queue = [...jobs];
	const outcomes: Outcome[] = [];
	const worker = async () => {
		for (let job = queue.shift(); job; job = queue.shift()) {
			const started = Date.now();
			const outcome = await run(job);
			outcomes.push(outcome);
			onDone(job, outcome, Math.round((Date.now() - started) / 1000));
		}
	};
	await Promise.all(Array.from({ length: limit }, worker));
	return outcomes;
};
