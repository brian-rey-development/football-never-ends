import "./nodeShims.ts";
import { readFile } from "node:fs/promises";
import { parentPort } from "node:worker_threads";
import type {
	SliceModule,
	Task,
	TaskResult,
	WorkerReply,
	WorkerRequest,
} from "./protocol.ts";
import { writeAtomically } from "./rosterCache.ts";

const SLICE_MODULE = "../sim/benchSlice.ts";

const isSliceModule = (value: unknown): value is SliceModule =>
	typeof value === "object" &&
	value !== null &&
	"generateRosters" in value &&
	"playSlice" in value;

// The slice code is the league engine, which the node project does not typecheck, so it is loaded by name at run time
const loadSlices = async (): Promise<SliceModule> => {
	const loaded: unknown = await import(
		new URL(SLICE_MODULE, import.meta.url).href
	);
	if (!isSliceModule(loaded)) {
		throw new Error(`${SLICE_MODULE} does not export the slice functions`);
	}
	return loaded;
};

let slices: Promise<SliceModule> | undefined;
const sliceModule = () => (slices ??= loadSlices());

const perform = async (task: Task): Promise<TaskResult> => {
	const { generateRosters, playSlice } = await sliceModule();
	if (task.kind === "rosters") {
		await writeAtomically(task.file, await generateRosters(task.seed));
		return null;
	}
	return playSlice(task, await readFile(task.rosterFile, "utf8"));
};

const reply = async ({ id, task }: WorkerRequest): Promise<WorkerReply> => {
	try {
		return { id, ok: true, result: await perform(task) };
	} catch (error) {
		return {
			id,
			ok: false,
			error:
				error instanceof Error ? (error.stack ?? error.message) : String(error),
		};
	}
};

if (parentPort === null) {
	throw new Error("worker.ts runs as a worker thread");
}
const port = parentPort;
port.on("message", (request: WorkerRequest) => {
	void reply(request).then((answer) => port.postMessage(answer));
});
