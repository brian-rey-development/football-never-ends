import { availableParallelism } from "node:os";
import {
	buildJobs,
	compareFingerprints,
	parseFingerprint,
	type JobResult,
	type NeutralityJob,
} from "./neutralityParse.ts";
import { runProfile } from "./runProfile.ts";
import { withSimSlot } from "../lib/simSlots.ts";

const MAX_PARALLEL = 8;

const runJob = async (job: NeutralityJob): Promise<JobResult> => {
	const output = await runProfile(job);
	return { job, fingerprint: parseFingerprint(output) };
};

const runAll = async (jobs: NeutralityJob[], limit: number) => {
	const results: JobResult[] = [];
	const queue = [...jobs];
	const worker = async () => {
		for (let job = queue.shift(); job; job = queue.shift()) {
			const next = job;
			results.push(await withSimSlot(() => runJob(next)));
		}
	};
	await Promise.all(Array.from({ length: limit }, worker));
	return results;
};

const start = Date.now();
const limit = Math.min(availableParallelism() - 1, MAX_PARALLEL);
const { rows, allMatch } = compareFingerprints(
	await runAll(buildJobs(), limit),
);
console.table(rows);
const matched = rows.filter((row) => row.match).length;
console.log(
	`${matched} of ${rows.length} match, ${Math.round((Date.now() - start) / 1000)}s`,
);
process.exit(allMatch ? 0 : 1);
