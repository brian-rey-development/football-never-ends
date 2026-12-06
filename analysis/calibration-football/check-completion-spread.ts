// Measures the mean and the spread of the pass model's rating terms over the game's own passes, which COMPLETION_BASELINE and COMPLETION_SPREAD_SCALE in passModel.ts undo. It plays the full bench (2,000 games, seed 1) and prints the two values to copy there.
// Run with `node analysis/calibration-football/check-completion-spread.ts`.
//
// A pass completes with chance logistic(A + z), where A is the part without ratings and z the rating terms. Averaged over z that is close to logistic((A + mean) / spread), so a logistic regression of the open field passes outside the last two minutes on the NFL log-odds a gives both, and the values that make the average the NFL's own are a spread of `spread` and a baseline of minus `mean`.
import {
	COMPLETION_BASELINE,
	COMPLETION_SPREAD_SCALE,
	goalClass,
	nflCompletionLogit,
} from "@fne/football/sim";
import { mergeSlices } from "./bench/merge.ts";
import { parseArgs } from "./bench/modes.ts";
import { runTasks, workerCount } from "./bench/pool.ts";
import type { Task } from "./bench/protocol.ts";
import {
	cacheKey,
	fileExists,
	hashSources,
	prepareCache,
	rosterFile,
} from "./bench/rosterCache.ts";
import { planSlices, rosterSeed, rosterSetsFor } from "./bench/slicePlan.ts";
import { outsideStatePasses } from "./latePassMetrics.ts";
import type { Play } from "./types.ts";

const NEWTON_STEPS = 25;
const DECIMALS = 3;

const playBench = async () => {
	const { mode } = parseArgs(["--full"]);
	const plan = planSlices(mode);
	const key = cacheKey(await hashSources(), mode.seed);
	await prepareCache(key);
	const sets = rosterSetsFor(plan);
	const present = await Promise.all(
		sets.map((set) => fileExists(rosterFile(key, set))),
	);
	const rosters: Task[] = sets.flatMap((set, i) =>
		present[i]
			? []
			: [
					{
						kind: "rosters",
						seed: rosterSeed(mode.seed, set),
						file: rosterFile(key, set),
					},
				],
	);
	await runTasks(rosters, workerCount());
	const slices: Task[] = plan.map((s) => ({
		kind: "slice",
		index: s.index,
		seed: s.seed,
		rosterFile: rosterFile(key, s.rosterSet),
		podTids: s.podTids,
		games: s.games,
	}));
	const results = await runTasks(slices, workerCount());
	return mergeSlices(results.flatMap((r) => (r === null ? [] : [r])));
};

// Inside the 20 a completion is logged with its air yards cut back to the gain, so only the open field has the drawn air yards
const openFieldPasses = (plays: readonly Play[]) =>
	outsideStatePasses(plays).flatMap((p) =>
		p.intendedYds === undefined || goalClass(p.yardsToGoal) !== undefined
			? []
			: [
					{
						a: nflCompletionLogit(p.intendedYds, p.yardsToGoal),
						y: p.complete,
					},
				],
	);

type Point = { a: number; y: boolean };

const newtonStep = (points: readonly Point[], [b0, b1]: [number, number]) => {
	let [g0, g1, h00, h01, h11] = [0, 0, 0, 0, 0];
	for (const { a, y } of points) {
		const p = 1 / (1 + Math.exp(-(b0 + b1 * a)));
		const w = p * (1 - p);
		[g0, g1] = [g0 + (Number(y) - p), g1 + (Number(y) - p) * a];
		[h00, h01, h11] = [h00 + w, h01 + w * a, h11 + w * a * a];
	}
	const det = h00 * h11 - h01 * h01;
	return [
		b0 + (h11 * g0 - h01 * g1) / det,
		b1 + (h00 * g1 - h01 * g0) / det,
	] satisfies [number, number];
};

const logisticRegression = (points: readonly Point[]) => {
	let beta: [number, number] = [0, 1];
	for (let i = 0; i < NEWTON_STEPS; i += 1) {
		beta = newtonStep(points, beta);
	}
	return beta;
};

const data = await playBench();
const points = openFieldPasses(data.plays);
const [intercept, slope] = logisticRegression(points);
// logistic(intercept + slope * a) = logistic((scale * a + baseline + mean) / spread)
const spread = COMPLETION_SPREAD_SCALE / slope;
const mean = intercept * spread - COMPLETION_BASELINE;
console.log(
	`${points.length} passes: rating terms mean ${mean.toFixed(DECIMALS)}, spread ${spread.toFixed(DECIMALS)}. Set COMPLETION_BASELINE = ${(-mean).toFixed(DECIMALS)} and COMPLETION_SPREAD_SCALE = ${spread.toFixed(DECIMALS)}`,
);
process.exit(0);
