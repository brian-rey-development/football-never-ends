import type { NflReference, RunResult } from "./runResult.ts";

// Outside of src, so it can use Node types. The specifier is a variable so the web type check does not follow it.
const READ_MODULE = "../../../tools/gm-harness/readResults.ts";

export type LoadedResults = {
	drawn: RunResult[];
	off: RunResult[];
	extreme: RunResult[];
	nfl: NflReference;
};

export const harnessResultsDir = (): string | undefined =>
	(globalThis as { process?: { env: Record<string, string | undefined> } })
		.process?.env.GM_HARNESS_RESULTS;

export const loadResults = async (dir: string): Promise<LoadedResults> => {
	const { readResults } = (await import(/* @vite-ignore */ READ_MODULE)) as {
		readResults: (
			dir: string,
		) => Promise<{ runs: RunResult[]; nfl: NflReference }>;
	};
	const { runs, nfl } = await readResults(dir);
	const stale = runs.filter((run) => run.decisions === undefined);
	if (stale.length > 0) {
		throw new Error(
			`${stale.length} result files in ${dir} have no decisions, rerun pnpm gm-harness to write them again`,
		);
	}
	return {
		drawn: runs.filter((run) => run.mode === "drawn"),
		off: runs.filter((run) => run.mode === "off"),
		extreme: runs.filter((run) => run.mode === "extreme"),
		nfl,
	};
};
