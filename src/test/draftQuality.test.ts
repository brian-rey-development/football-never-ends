import "fake-indexeddb/auto";
import { afterAll, assert, describe, test } from "vitest";
import { PRIOR_LEAGUES } from "./scouting/priorMeasure.ts";
import { idb } from "../worker/db/idb.ts";
import g from "../worker/util/g.ts";
import local from "../worker/util/local.ts";
import { appendToFile, getEnv, withSeededRandom } from "./helpers.ts";
import { spearman } from "./rankCorrelation.ts";
import { ConstantLevels } from "./setScoutingLevels.ts";
import { cleanup, createSimLeague, playToDraft } from "./smoke-helpers.ts";
import "../worker/index.ts";
import { mean } from "./harness/stats.ts";
import runPicks from "../worker/core/draft/runPicks.ts";
import remove from "../worker/core/league/remove.ts";

// Opt in with DRAFT_QUALITY=1. Plays the same 20 leagues at the lowest, the default and the highest scouting budget, drafts, and compares how well the AI's picks follow the prospects' true value, in the three ways of Quality below. A draft takes about 4 seconds, so the 60 of them run in about 4 minutes, which is why it is not in the default run. How much the AI files in a week is checked by the capacity test in draftReports.test.ts, which is in the default run, because the whole range of budgets moves rank correlation by about a point, so a budget that did nothing could not be told from one that did by this test alone. Measured on this branch on seeds 13 to 32 the paired difference between the highest budget and the lowest is 0.0139 (SE 0.0018) overall and 0.030 (SE 0.015) within rounds, which is why the test asserts the direction of the difference and not its size. The rest of what is here was measured on seeds 1 to 20. Against the version before scouting v3 the same leagues draft within 0.5 SE of it at the default and the highest budget, and 0.0084 (SE 0.0021) lower overall at the lowest. The AI picks with a probability that goes with its estimate of value to a high power, which was set for estimates with the whole spread of the true values, and an estimate that is brought back toward the mean of its position has less of it, so a team that knows little picks less sharply. Raising the power of the team ovr term from 40 to 53 gives back about a third of the gap at the lowest budget and leaves the other two where they are. These differences are small because every team of a league has the same budget here, so no team gains on another, and because a team that has not scouted a prospect already ranks the class at 0.90 with the truth and the highest budget at 0.93. What a budget is worth to one team against another in the same draft is in draftBudgetEdge.test.ts.
const enabled = getEnv("DRAFT_QUALITY") !== undefined;
const out = getEnv("DRAFT_QUALITY_OUT");

const LEVELS = { lowest: 1, default: 34, highest: 100 };
// Past the seeds of the leagues the prior was measured in, so a draft is not judged on the players the prior was made from
const SEEDS = Array.from({ length: 20 }, (_, i) => PRIOR_LEAGUES + 1 + i);
const TIMEOUT_MS = 90 * 60 * 1000;
const REGRET_ROUNDS = 2;

// A pick's place in the draft, so the order of picks across rounds is the order they were made in
const PICKS_PER_ROUND_BOUND = 100;

type Quality = {
	// Rank correlation of the order of the AI's picks and their true value, over the whole draft, which is what the first versions of this test measured
	overall: number;

	// The same inside each round, averaged over rounds, which does not reward only knowing which rounds a player goes in
	withinRounds: number;

	// What the AI's picks in the first two rounds lack of the true value the best prospects of the class would have had, as a share of that value. This is the regret against an oracle that picks the same number of players knowing every one's value.
	regret: number;
};

const sum = (xs: readonly number[]) => xs.reduce((total, x) => total + x, 0);

const byRound = <T extends { draft: { round: number } }>(players: T[]) => {
	const rounds = new Map<number, T[]>();
	for (const p of players) {
		rounds.set(p.draft.round, [...(rounds.get(p.draft.round) ?? []), p]);
	}
	return [...rounds.values()];
};

const getOrder = (p: { draft: { round: number; pick: number } }) =>
	(p.draft.round - 1) * PICKS_PER_ROUND_BOUND + p.draft.pick;

const getQuality = async (): Promise<Quality> => {
	const userTid = g.get("userTid");
	const drafted = (await idb.cache.players.getAll()).filter(
		(p) => p.draft.year === g.get("season") && p.draft.pick > 0,
	);
	const aiPicks = drafted.filter((p) => p.draft.tid !== userTid);
	const early = aiPicks.filter((p) => p.draft.round <= REGRET_ROUNDS);
	const oracle = drafted
		.toSorted((a, b) => b.value - a.value)
		.slice(0, early.length);
	const regret =
		1 - sum(early.map((p) => p.value)) / sum(oracle.map((p) => p.value));
	return {
		overall: spearman(
			aiPicks.map(getOrder),
			aiPicks.map((p) => -p.value),
		),
		withinRounds: mean(
			byRound(aiPicks).map((round) =>
				spearman(
					round.map(getOrder),
					round.map((p) => -p.value),
				),
			),
		),
		regret,
	};
};

const measure = (seed: number, level: number) =>
	withSeededRandom(seed, async () => {
		if (g.get("lid") !== undefined) {
			await remove(g.get("lid"));
		}
		await createSimLeague("Quality");
		local.scoutingLevels = new ConstantLevels(level);
		await playToDraft();
		await runPicks({ type: "untilEnd" }, {});
		return getQuality();
	});

const measureAll = async () => {
	const results = new Map<string, Quality>();
	for (const seed of SEEDS) {
		for (const level of Object.values(LEVELS)) {
			const quality = await measure(seed, level);
			results.set(`${seed}:${level}`, quality);
			appendToFile(
				out ?? "/dev/null",
				`[quality] seed=${seed} level=${level} overall=${quality.overall.toFixed(4)} withinRounds=${quality.withinRounds.toFixed(4)} regret=${quality.regret.toFixed(4)}\n`,
			);
		}
	}
	return results;
};

const METRICS: Record<string, (quality: Quality) => number> = {
	overall: (q) => q.overall,
	withinRounds: (q) => q.withinRounds,
};

const getResult = (
	results: Map<string, Quality>,
	seed: number,
	level: number,
) => {
	const found = results.get(`${seed}:${level}`);
	if (found === undefined) {
		throw new Error(`No draft was measured for seed ${seed} at level ${level}`);
	}
	return found;
};

const pairedDifference = (
	results: Map<string, Quality>,
	pick: (quality: Quality) => number,
	levelA: number,
	levelB: number,
) => {
	const diffs = SEEDS.map(
		(seed) =>
			pick(getResult(results, seed, levelA)) -
			pick(getResult(results, seed, levelB)),
	);
	const standardError =
		Math.sqrt(
			mean(diffs.map((d) => (d - mean(diffs)) ** 2)) *
				(diffs.length / (diffs.length - 1)),
		) / Math.sqrt(diffs.length);
	return { mean: mean(diffs), standardError };
};

describe.skipIf(!enabled)("draft quality", () => {
	test(
		"a bigger scouting budget does not draft worse, by the pairs of seeds",
		{ timeout: TIMEOUT_MS },
		async () => {
			const results = await measureAll();
			for (const [name, pick] of Object.entries(METRICS)) {
				const { mean: diff, standardError } = pairedDifference(
					results,
					pick,
					LEVELS.highest,
					LEVELS.lowest,
				);
				appendToFile(
					out ?? "/dev/null",
					`[paired] ${name} highest minus lowest ${diff.toFixed(4)} se ${standardError.toFixed(4)}\n`,
				);
				assert.isAbove(diff, 0, `${name}, ${diff} against ${standardError}`);
			}
		},
	);
	afterAll(cleanup);
});
