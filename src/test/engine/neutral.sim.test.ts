import { makeSeededRandom } from "@fne/kernel";
import { afterAll, assert, beforeAll, describe, test } from "vitest";
import g from "../../worker/util/g.ts";
import { drawMatchup, genLeague, initGameSim } from "./calibrationLeague.ts";
import {
	NEUTRAL,
	interceptionMatchupFactor,
	sackMatchupFactor,
	RUN_NEUTRAL,
	passProtection,
} from "@fne/football/sim";
import { envFlag, envInteger } from "./calibrationNode.ts";
import { mean } from "../harness/stats.ts";

// NEUTRAL_LEAGUES=100 NEUTRAL_SEED=1 NEUTRAL_REPORT=1 pnpm exec vitest --run --project football --reporter=verbose neutral
// recomputes NEUTRAL and RUN_NEUTRAL over 100 leagues and prints the means to copy into passModel.ts and runModel.ts
const DEFAULT_SEED = 7;
const DEFAULT_LEAGUES = 24;
const SEED = envInteger("NEUTRAL_SEED") ?? DEFAULT_SEED;
const LEAGUES = envInteger("NEUTRAL_LEAGUES") ?? DEFAULT_LEAGUES;
const GAMES_PER_LEAGUE = 40;
const Z_SCORE = 3;
const MAX_STANDARD_ERROR = 0.008;
const MS_PER_SECOND = 1000;
// 24 leagues took 17.8 s, 0.74 s a league, so the budget is twice that for each league on top of a base for the setup
const BASE_TIMEOUT_SECONDS = 30;
const SECONDS_PER_LEAGUE = 1.5;
const ABORT_BEFORE_TIMEOUT_MS = 5 * MS_PER_SECOND;
const TEST_TIMEOUT_MS =
	(BASE_TIMEOUT_SECONDS + SECONDS_PER_LEAGUE * LEAGUES) * MS_PER_SECOND;

const SACK_FACTOR = "sackFactor";
const INT_FACTOR = "interceptionFactor";
const FACTOR_KEYS = [SACK_FACTOR, INT_FACTOR];

const originalRandom = Math.random;

type Samples = Record<string, number[]>;

const watchPasses = (
	sim: Awaited<ReturnType<typeof initGameSim>>["sim"],
	samples: Samples,
) => {
	const push = (key: string, value: number) =>
		(samples[key] ??= []).push(value);
	const probComplete = sim.rules.probComplete;
	sim.rules.probComplete = (qb, target, defender, airYds) => {
		const q = qb.compositeRating;
		const t = target.compositeRating;
		push("qbAccuracy", q.passingAccuracy);
		push("qbDeep", q.passingDeep);
		push("qbVision", q.passingVision);
		push("receiverCatching", t.catching);
		push("receiverOpen", t.gettingOpen);
		push("receiverSpeed", t.speed);
		push("receiverRushing", t.rushing);
		const defense = sim.team[sim.field.d].compositeRating;
		push(
			"coverage",
			0.5 * (defender.compositeRating.passCoverage + defense.passCoverage),
		);
		push("teamCoverage", defense.passCoverage);
		push(
			"protection",
			sim.team[sim.field.o].compositeRating.passBlocking / defense.passRushing,
		);
		return probComplete(qb, target, defender, airYds);
	};
	const probSack = sim.rules.probSack;
	sim.rules.probSack = (qb) => {
		push(SACK_FACTOR, sackMatchupFactor(passProtection(sim)));
		return probSack(qb);
	};
	const probInt = sim.rules.probInt;
	sim.rules.probInt = (qb, defender, airYds, state) => {
		push(
			INT_FACTOR,
			interceptionMatchupFactor(
				sim.team[sim.field.d].compositeRating.passCoverage,
				passProtection(sim),
			),
		);
		return probInt(qb, defender, airYds, state);
	};
};

const watchRuns = (
	sim: Awaited<ReturnType<typeof initGameSim>>["sim"],
	samples: Samples,
) => {
	const push = (key: string, value: number) =>
		(samples[key] ??= []).push(value);
	const checkPenalties = sim.rules.checkPenalties;
	sim.rules.checkPenalties = (type, info) => {
		const runner = info?.ballCarrier;
		if (type === "run" && runner && runner.pos !== "QB") {
			push("runnerRushing", runner.compositeRating.rushing);
			push(
				"matchup",
				sim.team[sim.field.o].compositeRating.runBlocking /
					sim.team[sim.field.d].compositeRating.runStopping,
			);
		}
		return checkPenalties(type, info);
	};
};

type Abort = { value: boolean };

const collectLeague = async (abort: Abort) => {
	const samples: Samples = {};
	const numTeams = await genLeague();
	for (let game = 0; game < GAMES_PER_LEAGUE; game += 1) {
		if (abort.value) {
			throw new Error("neutral.test.ts was aborted");
		}
		const { sim } = await initGameSim(drawMatchup(numTeams), false);
		watchPasses(sim, samples);
		watchRuns(sim, samples);
		sim.run();
	}
	return samples;
};

const leagueMeans = async (abort: Abort) => {
	const means: Record<string, number[]> = {};
	for (let league = 0; league < LEAGUES; league += 1) {
		const samples = await collectLeague(abort);
		for (const [key, values] of Object.entries(samples)) {
			(means[key] ??= []).push(mean(values));
		}
	}
	return means;
};

const standardError = (values: readonly number[]) => {
	const centre = mean(values);
	const variance =
		values.reduce((sum, v) => sum + (v - centre) ** 2, 0) / (values.length - 1);
	return Math.sqrt(variance / values.length);
};

const REPORT_DECIMALS = 3;

const report = (means: Record<string, number[]>) => {
	for (const [key, values] of Object.entries(means)) {
		const centre = mean(values).toFixed(REPORT_DECIMALS);
		const se = standardError(values).toFixed(REPORT_DECIMALS);
		console.log(`NEUTRAL ${key} ${centre} (se ${se})`);
	}
};

const sampledMeans = async () => {
	const abort: Abort = { value: false };
	const timer = setTimeout(() => {
		abort.value = true;
	}, TEST_TIMEOUT_MS - ABORT_BEFORE_TIMEOUT_MS);
	try {
		return await leagueMeans(abort);
	} finally {
		abort.value = true;
		clearTimeout(timer);
	}
};

let cachedMeans: ReturnType<typeof sampledMeans> | undefined;
const means = () => (cachedMeans ??= sampledMeans());

describe("NEUTRAL composites", () => {
	beforeAll(() => {
		Math.random = makeSeededRandom(SEED);
	});
	afterAll(() => {
		Math.random = originalRandom;
		g.setWithoutSavingToDB("godMode", false);
	});

	test(
		"match the means a seeded sample of league play produces",
		{ timeout: TEST_TIMEOUT_MS },
		async () => {
			const sampled = await means();
			const expected: Record<string, number> = {
				...NEUTRAL,
				runnerRushing: RUN_NEUTRAL.runnerRushing,
				matchup: RUN_NEUTRAL.matchup,
			};
			if (envFlag("NEUTRAL_REPORT")) {
				report(sampled);
			}
			for (const [key, value] of Object.entries(expected)) {
				const se = standardError(sampled[key]!);
				assert.isBelow(se, MAX_STANDARD_ERROR, `${key} is too noisy`);
				assert.closeTo(mean(sampled[key]!), value, Z_SCORE * se, key);
			}
		},
	);

	test(
		"the sack and interception matchup factors average one over the attempts they apply to",
		{ timeout: TEST_TIMEOUT_MS },
		async () => {
			const sampled = await means();
			for (const key of FACTOR_KEYS) {
				const se = standardError(sampled[key]!);
				assert.closeTo(mean(sampled[key]!), 1, Z_SCORE * se, key);
			}
		},
	);
});
