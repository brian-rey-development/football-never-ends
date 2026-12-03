import { clamp, last } from "@fne/kernel";
import "fake-indexeddb/auto";
import { afterAll, assert, describe, test } from "vitest";
import { PHASE } from "../common/constants.ts";
import type { Player } from "../common/types/player.ts";
import { getContractSummaryOrThrow } from "../worker/core/contract/index.ts";
import { contractAmountForValue } from "../worker/core/player/genContract.ts";
import { PRIOR_LEAGUES } from "./scouting/priorMeasure.ts";
import { idb } from "../worker/db/idb.ts";
import g from "../worker/util/g.ts";
import local from "../worker/util/local.ts";
import { appendToFile, getEnv, withSeededRandom } from "./helpers.ts";
import { cleanup, createSimLeague, playToDraft } from "./smoke-helpers.ts";
import "../worker/index.ts";
import { mean } from "./harness/stats.ts";
import runPicks from "../worker/core/draft/runPicks.ts";
import remove from "../worker/core/league/remove.ts";
import newPhase from "../worker/core/phase/newPhase.ts";

// Opt in with RESIGN_EDGE=1. Whether a team that scouts well re-signs better than one that scouts badly. Half the teams of a league scout at the highest budget and half at the lowest, the same league is played to the re-signing phase again with the halves swapped, and the edge is the true market worth a team kept for each dollar it re-signed, the high half less the low half. Measured over 8 seeds, 13 to 20, with about 460 re-signings a seed, the edge is -0.003 (SE 0.003) on a worth of about 1.05 a dollar, so there is none to see. The test only holds that the low budget does not come out clearly ahead. Why the budget buys nothing here is not established. No games are played before the phase, so a team has no playing time to learn its own players from.
const enabled = getEnv("RESIGN_EDGE") !== undefined;
const out = getEnv("RESIGN_EDGE_OUT");

const HIGH_LEVEL = 100;
const LOW_LEVEL = 1;
const NUM_SEEDS = 8;
const SEEDS = Array.from(
	{ length: NUM_SEEDS },
	(_, i) => PRIOR_LEAGUES + 1 + i,
);
const TIMEOUT_MS = 60 * 60 * 1000;
// Worth a dollar the low budget may be ahead by before the test fails, about six standard errors of the measured edge
const EDGE_NOISE = 0.02;

const isHigh = (tid: number, evenHigh: boolean) => (tid % 2 === 0) === evenHigh;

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

type Kept = { high: boolean; worth: number; amount: number };

const standardError = (xs: readonly number[]) => {
	const center = mean(xs);
	const variance =
		xs.reduce((total, x) => total + (x - center) ** 2, 0) / (xs.length - 1);
	return Math.sqrt(variance / xs.length);
};

const rostered = () =>
	idb.cache.players.indexGetAll("playersByTid", [0, Infinity]);

// The veterans whose contracts end this season, on the teams the game runs
const loadExpiring = async () => {
	const season = g.get("season");
	const players = (await rostered()).filter(
		(p) =>
			p.tid !== g.get("userTid") &&
			getContractSummaryOrThrow(p).exp <= season &&
			p.draft.year !== season,
	);
	return new Map(players.map((p) => [p.pid, p.tid]));
};

// What the market would pay for the player he truly is
const trueWorth = (p: Player) =>
	clamp(
		contractAmountForValue(p.value, last(p.ratings).pos),
		g.get("minContract"),
		g.get("maxContract"),
	);

const loadKept = async (expiring: Map<number, number>, evenHigh: boolean) =>
	(await rostered())
		.filter((p) => expiring.get(p.pid) === p.tid)
		.map((p) => ({ p, amount: getContractSummaryOrThrow(p).amount }))
		.filter(({ amount }) => amount > g.get("minContract"))
		.map(({ p, amount }): Kept => ({
			high: isHigh(p.tid, evenHigh),
			worth: trueWorth(p),
			amount,
		}));

const resignSplit = async (evenHigh: boolean) => {
	if (g.get("lid") !== undefined) {
		await remove(g.get("lid"));
	}
	await createSimLeague("Resign");
	local.scoutingLevels = new SplitLevels(evenHigh);
	await playToDraft();
	await runPicks({ type: "untilEnd" }, {});
	await newPhase(PHASE.AFTER_DRAFT, {});
	const expiring = await loadExpiring();
	await newPhase(PHASE.RESIGN_PLAYERS, {});
	return loadKept(expiring, evenHigh);
};

const worthPerDollar = (kept: readonly Kept[], high: boolean) => {
	const own = kept.filter((row) => row.high === high);
	const total = (pick: (row: Kept) => number) =>
		own.reduce((sum, row) => sum + pick(row), 0);
	return total((row) => row.worth) / total((row) => row.amount);
};

const measureSeed = async (seed: number) => {
	const first = await withSeededRandom(seed, () => resignSplit(true));
	const second = await withSeededRandom(seed, () => resignSplit(false));
	const kept = [...first, ...second];
	return {
		high: worthPerDollar(kept, true),
		low: worthPerDollar(kept, false),
		count: kept.length,
	};
};

describe.skipIf(!enabled)("re-sign scouting edge", () => {
	test(
		"the lowest scouting budget does not re-sign better than the highest",
		{ timeout: TIMEOUT_MS },
		async () => {
			const edges: number[] = [];
			for (const seed of SEEDS) {
				const { high, low, count } = await measureSeed(seed);
				edges.push(high - low);
				appendToFile(
					out ?? "/dev/null",
					`[resign edge] seed ${seed} high ${high.toFixed(4)} low ${low.toFixed(4)} re-signs ${count}\n`,
				);
			}
			const edge = mean(edges);
			const se = standardError(edges);
			appendToFile(
				out ?? "/dev/null",
				`[resign edge] highest minus lowest ${edge.toFixed(4)} se ${se.toFixed(4)}\n`,
			);
			assert.isAbove(edge, -EDGE_NOISE);
		},
	);
	afterAll(cleanup);
});
