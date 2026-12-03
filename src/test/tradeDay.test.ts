import "fake-indexeddb/auto";
import { afterAll, describe, test } from "vitest";
import { PHASE } from "../common/constants.ts";
import { getCpuMs, getEnv, withSeededRandom } from "./helpers.ts";
import { cleanup, createSimLeague } from "./smoke-helpers.ts";
import { ConstantLevels } from "./setScoutingLevels.ts";
import local from "../worker/util/local.ts";
import autoSign from "../worker/core/freeAgents/autoSign.ts";
import decreaseDemands from "../worker/core/freeAgents/decreaseDemands.ts";
import newPhase from "../worker/core/phase/newPhase.ts";
import { advanceDay } from "../worker/core/scouting/deliver.ts";
import betweenAiTeams from "../worker/core/trade/betweenAiTeams.ts";

// Run with BENCH_TRADE_DAY=1. Times in CPU time, user and system together, what a day of the regular season does apart from its games, which is everything the scouting changes touch there, the AI's trades and signings and the scouting step that ranks about 1,700 players each week. Day 0 is cold, with nothing cached, and the rest are warm, so the cost of a first day and of the days after it are separate. One process is one cold run, so a comparison takes a process for each side.
const enabled = getEnv("BENCH_TRADE_DAY") !== undefined;
const levelText = getEnv("BENCH_LEVEL");

const DAYS_PER_WEEK = 7;
const WEEKS = 5;
const DAYS = DAYS_PER_WEEK * WEEKS;
const SEED = 1;
const TIMEOUT_MS = 30 * 60 * 1000;

const median = (xs: number[]) => xs.toSorted((a, b) => a - b)[xs.length >> 1]!;

const timed = async (run: () => Promise<unknown>) => {
	const start = getCpuMs();
	await run();
	return getCpuMs() - start;
};

const describeTimes = (label: string, times: number[]) =>
	`${label} cold=${times[0]!.toFixed(1)}ms median=${median(times.slice(1)).toFixed(1)}ms min=${Math.min(...times.slice(1)).toFixed(1)}ms`;

describe.skipIf(!enabled)("regular season day benchmark", () => {
	test("football", { timeout: TIMEOUT_MS }, async () => {
		await withSeededRandom(SEED, async () => {
			await createSimLeague("Bench");
			if (levelText !== undefined) {
				local.scoutingLevels = new ConstantLevels(Number(levelText));
			}
			await newPhase(PHASE.REGULAR_SEASON, {});
			const day: number[] = [];
			const step: number[] = [];
			for (let i = 0; i < DAYS; i++) {
				day.push(
					await timed(async () => {
						await decreaseDemands();
						await autoSign();
						await betweenAiTeams();
					}),
				);
				step.push(await timed(() => advanceDay()));
			}
			console.log(`[bench] ${describeTimes("trade day", day)}`);
			const weeks = Array.from({ length: WEEKS }, (_, w) =>
				step
					.slice(w * DAYS_PER_WEEK, (w + 1) * DAYS_PER_WEEK)
					.reduce((total, ms) => total + ms, 0),
			);
			console.log(`[bench] ${describeTimes("scouting step per week", weeks)}`);
		});
	});
	afterAll(cleanup);
});
