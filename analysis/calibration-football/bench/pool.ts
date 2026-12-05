import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";
import type {
	Task,
	TaskResult,
	WorkerReply,
	WorkerRequest,
} from "./protocol.ts";

const WORKER_URL = new URL("./worker.ts", import.meta.url);
const HOOKS_URL = new URL("./registerHooks.ts", import.meta.url);
export const WORKERS_ENV = "BENCH_WORKERS";

export const workerCount = (
	env: string | undefined = process.env[WORKERS_ENV],
) => {
	const free = Math.max(1, availableParallelism() - 1);
	const cap = env === undefined ? free : Number(env);
	if (!Number.isInteger(cap) || cap < 1) {
		throw new Error(`${WORKERS_ENV} must be a positive integer, got "${env}"`);
	}
	return Math.min(free, cap);
};

const spawn = () =>
	new Worker(WORKER_URL, { execArgv: ["--import", HOOKS_URL.href] });

// Results come back in task order, whichever worker finished first
export const runTasks = (
	tasks: readonly Task[],
	workers: number,
): Promise<TaskResult[]> =>
	new Promise((resolve, reject) => {
		const results: TaskResult[] = Array.from(
			{ length: tasks.length },
			() => null,
		);
		const pool = Array.from({ length: Math.min(workers, tasks.length) }, spawn);
		let next = 0;
		let pending = tasks.length;
		const stop = () => Promise.all(pool.map((w) => w.terminate()));
		const fail = (error: Error) => void stop().then(() => reject(error));
		const feed = (worker: Worker) => {
			if (next >= tasks.length) {
				return;
			}
			const id = next;
			next += 1;
			const request: WorkerRequest = { id, task: tasks[id]! };
			worker.postMessage(request);
		};
		for (const worker of pool) {
			worker.on("error", fail);
			worker.on("message", (reply: WorkerReply) => {
				if (!reply.ok) {
					fail(new Error(`task ${reply.id} failed\n${reply.error}`));
					return;
				}
				results[reply.id] = reply.result;
				pending -= 1;
				if (pending === 0) {
					void stop().then(() => resolve(results));
					return;
				}
				feed(worker);
			});
			feed(worker);
		}
		if (tasks.length === 0) {
			resolve(results);
		}
	});
