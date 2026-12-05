// pnpm bench plays the quick mode and pnpm bench --full the full one, each across worker threads, and judges every rate against its nflverse target. --report also writes analysis/calibration-football/report.html.
import { readFile, writeFile } from "node:fs/promises";
import { compare } from "../compare.ts";
import { compute, computeMetrics } from "../metrics.ts";
import { computeRatingLinks, simOnlyRows } from "../ratingLinks.ts";
import { renderReport, renderTextReport } from "../report.ts";
import { parseTargets } from "../targets.ts";
import { exitCodeFor, renderVerdicts } from "./benchReport.ts";
import { mergeSlices } from "./merge.ts";
import { parseArgs, type Mode } from "./modes.ts";
import { runTasks, workerCount } from "./pool.ts";
import type { SliceResult, Task } from "./protocol.ts";
import { judge } from "./rate.ts";
import { NFL_SAMPLE_GAMES, RATES } from "./rates.ts";
import {
	cacheKey,
	fileExists,
	hashSources,
	prepareCache,
	rosterFile,
} from "./rosterCache.ts";
import {
	planSlices,
	rosterSeed,
	rosterSetsFor,
	type SliceSpec,
} from "./slicePlan.ts";

const MS_PER_SECOND = 1000;
const TARGETS_URL = new URL("../targets.json", import.meta.url);
const REPORT_URL = new URL("../report.html", import.meta.url);

const missingRosters = async (
	plan: readonly SliceSpec[],
	mode: Mode,
	key: string,
): Promise<Task[]> => {
	const sets = rosterSetsFor(plan);
	const present = await Promise.all(
		sets.map((set) => fileExists(rosterFile(key, set))),
	);
	return sets.flatMap((set, i) =>
		present[i]
			? []
			: [
					{
						kind: "rosters" as const,
						seed: rosterSeed(mode.seed, set),
						file: rosterFile(key, set),
					},
				],
	);
};

const sliceTasks = (plan: readonly SliceSpec[], key: string): Task[] =>
	plan.map((s) => ({
		kind: "slice",
		index: s.index,
		seed: s.seed,
		rosterFile: rosterFile(key, s.rosterSet),
		podTids: s.podTids,
		games: s.games,
	}));

const play = async (mode: Mode, workers: number): Promise<SliceResult> => {
	const plan = planSlices(mode);
	const key = cacheKey(await hashSources(), mode.seed);
	await prepareCache(key);
	await runTasks(await missingRosters(plan, mode, key), workers);
	const results = await runTasks(sliceTasks(plan, key), workers);
	return mergeSlices(
		results.flatMap((result) => (result === null ? [] : [result])),
	);
};

const writeReport = async (data: SliceResult, mode: Mode) => {
	const targets = parseTargets(JSON.parse(await readFile(TARGETS_URL, "utf8")));
	const comparisons = compare(compute(data), targets);
	const ratingLinks = computeRatingLinks(data.plays, data.ratings);
	const simOnly = simOnlyRows(data.rosterGames);
	console.log(`\n${renderTextReport({ comparisons, ratingLinks, simOnly })}\n`);
	await writeFile(
		REPORT_URL,
		renderReport({
			comparisons,
			simGames: mode.games,
			targets,
			ratingLinks,
			simOnly,
		}),
	);
};

const main = async () => {
	const { mode, report } = parseArgs(process.argv.slice(2));
	const workers = workerCount();
	const start = performance.now();
	const data = await play(mode, workers);
	const metrics = computeMetrics(data);
	const judgements = RATES.map((rate) =>
		judge(rate, metrics[rate.id]?.value ?? null, mode.games, NFL_SAMPLE_GAMES),
	);
	console.log(renderVerdicts(judgements));
	const seconds = (performance.now() - start) / MS_PER_SECOND;
	console.log(
		`${mode.name} bench, ${mode.games} games, ${workers} workers, ${seconds.toFixed(1)} s`,
	);
	if (report) {
		await writeReport(data, mode);
	}
	return exitCodeFor(judgements);
};

process.exit(await main());
