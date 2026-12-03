import { makeSeededRandom } from "@fne/kernel";
import { afterAll, assert, describe, test } from "vitest";
import g from "../../worker/util/g.ts";
import {
	NFL_PERIODS,
	NFL_QUARTER_MINUTES,
} from "../../../analysis/calibration-football/constants.ts";
import { parseTargets } from "../../../analysis/calibration-football/targets.ts";
import {
	COMPLETION_OUTSIDE_STATE_ID,
	outsideStatePasses,
} from "../../../analysis/calibration-football/latePassMetrics.ts";
import { clusteredShare } from "../../../analysis/calibration-football/stats.ts";
import type { StateAttempt } from "../../../analysis/calibration-football/passStateLikelihoods.ts";
import {
	fitStates,
	type Strength,
} from "../../../analysis/calibration-football/passStateModel.ts";
import type { Play } from "../../../analysis/calibration-football/types.ts";
import { envFlag, envInteger, readText } from "./calibrationNode.ts";
import { simulate } from "../../../analysis/calibration-football/sim/calibrationSim.ts";
import {
	goalClass,
	PASS_STATE_COUNT,
	passStateIndex,
	PASS_STATE_FIT,
} from "@fne/football/sim";

// GAMES=3000 PASS_STATE_REPORT=1 pnpm exec vitest --run --project football passStateEndToEnd
// prints every cell, and the step that would put COMPLETION_BASELINE on the bench target
const SEED = 20260;
const GAMES = envInteger("PASS_STATE_GAMES") ?? 1500;
const TEST_TIMEOUT_MS = 10 * 60 * 1000;
const Z_LIMIT = 4;
const MIN_ATTEMPTS = 150;
const NO_PULL: Strength = {
	air: 0,
	airScale: 0,
	completion: 0,
	interception: 0,
	yac: 0,
};

const TARGETS_URL = new URL(
	"../../../analysis/calibration-football/targets.json",
	import.meta.url,
);

const originalRandom = Math.random;

const stateOf = (p: Play) =>
	passStateIndex({
		quarter: p.quarter,
		numPeriods: NFL_PERIODS,
		minutesLeft: p.minutesLeft,
		quarterMinutes: NFL_QUARTER_MINUTES,
		scoreDiff: p.scoreDiff,
	});

// Inside the 20 a completion is logged with its air yards cut back to fit the total gain that goalPassYards draws, see drawGoalLineCatch, so the air yards of the passes there are not the ones the fit read and a cell is compared on the open field, where the draw is logged as drawn
const attemptOf = (p: Play, state: number): StateAttempt | undefined =>
	p.intendedYds === undefined || goalClass(p.yardsToGoal) !== undefined
		? undefined
		: {
				state,
				season: 0,
				scoreDiff: p.scoreDiff,
				air: p.intendedYds,
				down: p.down,
				toGo: p.toGo,
				toGoal: p.yardsToGoal,
				complete: p.complete,
				interception: p.interception,
				yac: undefined,
			};

const stateAttempts = (plays: readonly Play[]) =>
	plays
		.filter((p) => p.kind === "pass")
		.flatMap((p) => {
			const state = stateOf(p);
			const attempt = state === undefined ? undefined : attemptOf(p, state);
			return attempt ? [attempt] : [];
		});

type Run = Awaited<ReturnType<typeof simulate>>;
let cached: Promise<Run> | undefined;
const simulated = () => {
	Math.random = makeSeededRandom(SEED);
	cached ??= simulate(GAMES);
	return cached;
};

afterAll(() => {
	Math.random = originalRandom;
	g.setWithoutSavingToDB("godMode", false);
});

const outsideAttempts = (plays: readonly Play[]) =>
	outsideStatePasses(plays).flatMap((p) => {
		const attempt = attemptOf(p, 0);
		return attempt ? [attempt] : [];
	});

const zOf = (
	sim: number,
	base: number,
	fit: number,
	se: number,
	baseSe: number,
) => (sim - base - fit) / Math.hypot(se, baseSe);

type CellCheck = { state: number; name: string; z: number };

type Baseline = ReturnType<typeof fitStates>[number];

// The sim's passes outside the last two minutes sit at an offset from the NFL tables of their own, so a cell is compared with the shift the fit puts on top of that offset, measured with the same estimator
const cellChecks = (
	attempts: readonly StateAttempt[],
	base: Baseline,
): CellCheck[] => {
	const free = fitStates(attempts, NO_PULL);
	return free.flatMap((cell, state) => {
		if (cell.n < MIN_ATTEMPTS) {
			return [];
		}
		const fit = PASS_STATE_FIT[state]!;
		const check = (name: string, z: number) => ({ state, name, z });
		return [
			check(
				"air shift",
				zOf(
					cell.airShift,
					base.airShift,
					fit.airShift,
					cell.airShiftSe,
					base.airShiftSe,
				),
			),
			check(
				"air spread",
				zOf(
					Math.log(cell.airScale),
					Math.log(base.airScale),
					Math.log(fit.airScale),
					cell.airLogScaleSe,
					base.airLogScaleSe,
				),
			),
			check(
				"completion",
				zOf(
					cell.completionShift,
					base.completionShift,
					fit.completionShift,
					cell.completionShiftSe,
					base.completionShiftSe,
				),
			),
			check(
				"interception",
				zOf(
					Math.log(cell.interceptionMultiplier),
					Math.log(base.interceptionMultiplier),
					Math.log(fit.interceptionMultiplier),
					cell.interceptionLogSe,
					base.interceptionLogSe,
				),
			),
		];
	});
};

describe("the pass state of simulated games", () => {
	test(
		"every state cell with enough passes throws the way PASS_STATE_FIT says, measured with the estimator that made the fit",
		{ timeout: TEST_TIMEOUT_MS },
		async () => {
			const { plays } = await simulated();
			const base = fitStates(outsideAttempts(plays), NO_PULL)[0]!;
			const checks = cellChecks(stateAttempts(plays), base);
			assert.isAbove(checks.length, PASS_STATE_COUNT);
			if (envFlag("PASS_STATE_REPORT")) {
				for (const c of checks) {
					console.log(`cell ${c.state} ${c.name} z ${c.z.toFixed(2)}`);
				}
			}
			for (const c of checks) {
				assert.isBelow(Math.abs(c.z), Z_LIMIT, `cell ${c.state} ${c.name}`);
			}
		},
	);

	test(
		"the completion outside the last two minutes of a half is the NFL's, within the standard error of both",
		{ timeout: TEST_TIMEOUT_MS },
		async () => {
			const { plays } = await simulated();
			const outside = outsideStatePasses(plays);
			const sim = clusteredShare(
				outside,
				(p) => p.team,
				(p) => p.complete,
			);
			const targets = parseTargets(JSON.parse(await readText(TARGETS_URL)));
			const nfl = targets.metrics[COMPLETION_OUTSIDE_STATE_ID]!;
			const se = Math.sqrt((sim.se ?? 0) ** 2 + (nfl.se ?? 0) ** 2);
			if (envFlag("PASS_STATE_REPORT")) {
				const perLogit = outsideSpread(outside);
				const step = (nfl.value! - sim.value!) / 100 / perLogit;
				console.log(
					`outside completion sim ${sim.value!.toFixed(2)} NFL ${nfl.value!.toFixed(2)} se ${se.toFixed(2)}, COMPLETION_BASELINE step ${step.toFixed(4)} se ${(se / 100 / perLogit).toFixed(4)}`,
				);
			}
			assert.closeTo(sim.value!, nfl.value!, Z_LIMIT * se);
		},
	);
});

const DEPTH_STEP = 1;

// The share of the completion rate that moves with one unit of log-odds, the mean of p(1-p) over the passes, which each air yards value's own completion rate stands in for
const outsideSpread = (outside: readonly Play[]) => {
	const byDepth = new Map<number, { n: number; made: number }>();
	for (const p of outside.filter((x) => x.intendedYds !== undefined)) {
		const key = Math.round(p.intendedYds! / DEPTH_STEP);
		const cell = byDepth.get(key) ?? { n: 0, made: 0 };
		cell.n += 1;
		cell.made += p.complete ? 1 : 0;
		byDepth.set(key, cell);
	}
	let total = 0;
	for (const { n, made } of byDepth.values()) {
		const rate = made / n;
		total += n * rate * (1 - rate);
	}
	return total / outside.length;
};
