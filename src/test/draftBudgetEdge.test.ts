import "fake-indexeddb/auto";
import { afterAll, assert, describe, test } from "vitest";
import { PLAYER } from "../common/constants.ts";
import type { Player } from "../common/types/player.ts";
import { PRIOR_LEAGUES } from "./scouting/priorMeasure.ts";
import updateOvrMeanStd from "../worker/core/player/updateOvrMeanStd.ts";
import value from "../worker/core/player/value.ts";
import { idb } from "../worker/db/idb.ts";
import g from "../worker/util/g.ts";
import local from "../worker/util/local.ts";
import { appendToFile, getEnv, withSeededRandom } from "./helpers.ts";
import { cleanup, createSimLeague, playToDraft } from "./smoke-helpers.ts";
import "../worker/index.ts";
import { mean } from "./harness/stats.ts";
import runPicks from "../worker/core/draft/runPicks.ts";
import remove from "../worker/core/league/remove.ts";
import develop from "../worker/core/player/develop.ts";

// Opt in with DRAFT_QUALITY=1. What a scouting budget is worth to one team against another, which draftQuality.test.ts cannot say, because there every team has the same budget and nobody gains on anybody, and because a rank correlation near 0.9 has little room left to move. Here half the teams of a league scout at the highest budget and half at the lowest, the same league is drafted again with the halves swapped so every pick slot is held once at each budget, and the edge is the true value of what the high half drafted less what the low half did, a pick. Measured over 20 leagues, seeds 13 to 32, the edge is 0.79 (SE 0.075) of true value a pick at the draft, 1.74 (SE 0.17) in the first two rounds, and 1.14 (SE 0.16) in what the players are worth four seasons on. A pick slot is worth about 0.15 of value over the whole draft, so the highest budget drafts as if each of its picks came about five slots earlier than the lowest's. The 40 drafts run in about 3 minutes.
const enabled = getEnv("DRAFT_QUALITY") !== undefined;
const out = getEnv("DRAFT_QUALITY_OUT");

const HIGH_LEVEL = 100;
const LOW_LEVEL = 1;
// Past the seeds of the leagues the prior was measured in, so a draft is not judged on the players the prior was made from
const SEEDS = Array.from({ length: 20 }, (_, i) => PRIOR_LEAGUES + 1 + i);
const TIMEOUT_MS = 60 * 60 * 1000;
const FUTURE_SEASONS = 4;
const EARLY_ROUNDS = 2;

// The edge a budget should buy, in true value a pick: enough to be seen over 20 leagues, and well short of a round of the draft, which is worth about 5
const EDGE_MIN = 0.3;
const EDGE_MAX = 1.5;

const isHigh = (tid: number, evenHigh: boolean) => (tid % 2 === 0) === evenHigh;

// Half the league at each budget, by whether a team's number is even
class SplitLevels extends Map<string, number> {
	evenHigh: boolean;
	constructor(evenHigh: boolean) {
		super();
		this.evenHigh = evenHigh;
	}
	override has() {
		return true;
	}
	override get(key: string) {
		return isHigh(Number(key.split(":").at(-1)), this.evenHigh)
			? HIGH_LEVEL
			: LOW_LEVEL;
	}
}

type Worth = { now: number; later: number };

type Pick = Worth & { high: boolean; round: number };

const standardError = (xs: readonly number[]) => {
	const center = mean(xs);
	const variance =
		xs.reduce((total, x) => total + (x - center) ** 2, 0) / (xs.length - 1);
	return Math.sqrt(variance / xs.length);
};

const loadProspects = async () =>
	(
		await idb.cache.players.indexGetAll("playersByTid", PLAYER.UNDRAFTED)
	).filter((p) => p.draft.year === g.get("season"));

const getLaterWorth = (p: Player) => {
	const grown = structuredClone(p);
	develop(grown, FUTURE_SEASONS, false, undefined, true);
	return value(grown, {
		noPot: true,
		ovrMean: local.playerOvrMean,
		ovrStd: local.playerOvrStd,
	});
};

// What each prospect is truly worth at the draft and some seasons on, by the game's own development. It is drawn once a league, so the two drafts of a pair judge a player by the same future.
const getWorths = async () => {
	await updateOvrMeanStd();
	const worths = new Map<number, Worth>();
	for (const p of await loadProspects()) {
		worths.set(p.pid, { now: p.value, later: getLaterWorth(p) });
	}
	return worths;
};

const loadAiPicks = async (evenHigh: boolean, worths: Map<number, Worth>) => {
	const drafted = (await idb.cache.players.getAll()).filter(
		(p) => p.draft.pick > 0 && worths.has(p.pid),
	);
	return drafted
		.filter((p) => p.draft.tid !== g.get("userTid"))
		.map((p): Pick => ({
			...worths.get(p.pid)!,
			high: isHigh(p.draft.tid, evenHigh),
			round: p.draft.round,
		}));
};

const draftSplit = async (evenHigh: boolean, known?: Map<number, Worth>) => {
	if (g.get("lid") !== undefined) {
		await remove(g.get("lid"));
	}
	await createSimLeague("Edge");
	local.scoutingLevels = new SplitLevels(evenHigh);
	await playToDraft();
	const worths = known ?? (await getWorths());
	await runPicks({ type: "untilEnd" }, {});
	return { picks: await loadAiPicks(evenHigh, worths), worths };
};

const measureSeed = async (seed: number) => {
	const first = await withSeededRandom(seed, () => draftSplit(true));
	const second = await withSeededRandom(seed, () =>
		draftSplit(false, first.worths),
	);
	return [...first.picks, ...second.picks];
};

const EDGES: Record<string, (pick: Pick) => number | undefined> = {
	now: (pick) => pick.now,
	nowEarlyRounds: (pick) => (pick.round <= EARLY_ROUNDS ? pick.now : undefined),
	later: (pick) => pick.later,
};

const getEdge = (
	picks: readonly Pick[],
	worth: (pick: Pick) => number | undefined,
) => {
	const of = (high: boolean) =>
		picks
			.filter((pick) => pick.high === high)
			.map(worth)
			.filter((x) => x !== undefined);
	return mean(of(true)) - mean(of(false));
};

const report = (name: string, edges: readonly number[]) => {
	const summary = { mean: mean(edges), standardError: standardError(edges) };
	appendToFile(
		out ?? "/dev/null",
		`[edge] ${name} highest minus lowest ${summary.mean.toFixed(4)} se ${summary.standardError.toFixed(4)}\n`,
	);
	return summary;
};

describe.skipIf(!enabled)("draft budget edge", () => {
	test(
		"the highest scouting budget drafts better than the lowest in the same draft, by a modest amount",
		{ timeout: TIMEOUT_MS },
		async () => {
			const bySeed: Pick[][] = [];
			for (const seed of SEEDS) {
				bySeed.push(await measureSeed(seed));
			}
			const summaries = new Map(
				Object.entries(EDGES).map(([name, worth]) => [
					name,
					report(
						name,
						bySeed.map((picks) => getEdge(picks, worth)),
					),
				]),
			);
			const now = summaries.get("now")!.mean;
			assert.isAbove(now, EDGE_MIN);
			assert.isBelow(now, EDGE_MAX);
		},
	);
	afterAll(cleanup);
});
