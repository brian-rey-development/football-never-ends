import "fake-indexeddb/auto";
import { afterAll, describe, test } from "vitest";
import { startAutoPlay } from "../worker/core/league/autoPlay.ts";
import { MAX_BYTES_PER_GENERATION } from "@fne/football/scouting";
import { memoizedEstimate } from "../worker/core/scouting/estimate/liveEstimator.ts";
import { idb } from "../worker/db/idb.ts";
import g from "../worker/util/g.ts";
import local from "../worker/util/local.ts";
import { PHASE } from "../common/constants.ts";
import { getCpuMs, getEnv, withSeededRandom } from "./helpers.ts";
import { ConstantLevels } from "./setScoutingLevels.ts";
import { cleanup, createSimLeague } from "./smoke-helpers.ts";
import "../worker/index.ts";
import runPicks from "../worker/core/draft/runPicks.ts";
import play from "../worker/core/freeAgents/play.ts";
import newPhase from "../worker/core/phase/newPhase.ts";

// Run with BENCH_DRAFT_FA=1, and BENCH_LEVEL to set every team's scouting level. Plays to the phase before the one timed, so the phase start work of scouting (where AI teams file their reports for the phase) happens once and inside the timing. Times the start of the draft and its picks, and the start of free agency and 30 days of it, from a cold estimate cache, and prints the largest cache seen, the sizes of what the estimates keep (timelines and cache entries) after the draft, and how many reports AI teams have filed, so two runs can be compared with ab.sh. One process is one cold run.
const enabled = getEnv("BENCH_DRAFT_FA") !== undefined;
const levelText = getEnv("BENCH_LEVEL");

const STARTING_SEASON = 2016;
const FREE_AGENCY_DAYS = 30;
const SEED = 1;
const POLL_MS = 1;
const TIMEOUT_MS = 30 * 60 * 1000;

type ReportCounts = { entries: number; reports: number };

// AI teams' reports, as entries stored and as reports they stand for, so a run that filed none is not mistaken for a fast one
const countAiReports = async (): Promise<ReportCounts> => {
	const counts = { entries: 0, reports: 0 };
	for (const p of await idb.cache.players.getAll()) {
		for (const reports of Object.values(p.aiScoutingReports ?? {})) {
			counts.entries += reports.length;
			counts.reports += reports.reduce((total, r) => total + r.count, 0);
		}
	}
	return counts;
};

const getSizes = () =>
	`cache=${memoizedEstimate.size()} timelines=${memoizedEstimate.caches.timelines.size()}`;

const measure = async (label: string, run: () => Promise<void>) => {
	let maxSize = 0;
	const timer = setInterval(() => {
		maxSize = Math.max(maxSize, memoizedEstimate.size());
	}, POLL_MS);
	const start = performance.now();
	const cpuStart = getCpuMs();
	await run();
	clearInterval(timer);
	const ms = Math.round(performance.now() - start);
	const cpuMs = Math.round(getCpuMs() - cpuStart);
	const counts = await countAiReports();
	console.log(
		`[bench] ${label} ${ms}ms cpu=${cpuMs}ms maxCacheSize=${maxSize} bytesPerGeneration=${MAX_BYTES_PER_GENERATION} ${getSizes()} aiReportEntries=${counts.entries} aiReports=${counts.reports}`,
	);
};

describe.skipIf(!enabled)("draft and free agency benchmark", () => {
	test("football", { timeout: TIMEOUT_MS }, async () => {
		await withSeededRandom(SEED, async () => {
			await createSimLeague("Bench");
			if (levelText !== undefined) {
				local.scoutingLevels = new ConstantLevels(Number(levelText));
			}
			await startAutoPlay(STARTING_SEASON, PHASE.DRAFT_LOTTERY, {});
			console.log(`[bench] phase=${g.get("phase")}`);

			await measure("draft", async () => {
				await newPhase(PHASE.DRAFT, {});
				await runPicks({ type: "untilEnd" }, {});
			});

			await startAutoPlay(STARTING_SEASON, PHASE.RESIGN_PLAYERS, {});
			console.log(`[bench] phase=${g.get("phase")}`);
			await measure(`free agency ${FREE_AGENCY_DAYS} days`, async () => {
				await newPhase(PHASE.FREE_AGENCY, {});
				await play(FREE_AGENCY_DAYS, {});
			});
		});
	});
	afterAll(cleanup);
});
