import { afterEach, assert, describe, test, vi } from "vitest";
import { MAX_LEVEL } from "@fne/football";
import { REPORTS_PER_SEASON_LIMIT } from "@fne/football/scouting";
import {
	getSdContext,
	skillVariance,
} from "../../worker/core/scouting/estimate/liveEstimator.ts";
import { PHASE } from "../../common/constants.ts";
import { getReportsPerWeek } from "../../common/scoutingReports.ts";
import type { AiScoutingReport } from "@fne/football/scouting";
import type { Phase } from "../../common/types/phase.ts";
import type { Player } from "../../common/types/player.ts";
import { randInt, shuffle } from "../../common/random.ts";
import { withSeededRandom } from "../helpers.ts";
import { SAMPLING_TIMEOUT_MS } from "../timeouts.ts";
import { setScoutingLevels } from "../setScoutingLevels.ts";
import { idb } from "../../worker/db/idb.ts";
import { getScoutingLevel } from "../../worker/core/scouting/estimate/levels.ts";
import * as football from "@fne/football/scouting";
import * as teamPerception from "../../worker/core/player/teamPerception.ts";
import updateOvrMeanStd from "../../worker/core/player/updateOvrMeanStd.ts";
import {
	aroundPicks,
	getSpending,
	loadPickPositions,
	loadPool,
	type Candidate,
	type Spending,
} from "../../worker/core/scouting/aiSelection.ts";
import { everyone, numTeams, SEASON, setup, USER } from "./aiReportsKit.ts";

const CASES_PER_PHASE = 12;
const SEED = 9_000_000;
const MIN_LEVEL = 1;
const TIE_BUCKETS = 3;
const REPORTED_SHARE = 0.4;
const SEASONS_BACK = 3;
const MAX_REPORT_TEAMS = 4;
const MAX_REPORTS = 5;
const MIN_PRECISION = 0.005;
const PRECISION_RANGE = 0.03;
const STATS_SHARE = 0.5;

const scoreFor = (
	tid: number,
	level: number,
	{ p, pid, value }: Candidate,
) => ({
	pid,
	score: value * Math.sqrt(skillVariance(getSdContext(p, tid, level, "ai"))),
});

// The choice written the plain way. Every candidate of the pool is scored for every team and the best few are taken, with no early stop.
const exhaustive = async (phase: Phase, tids: number[]) => {
	const pool = await loadPool(phase);
	const picks = pool.aroundPicks ? await loadPickPositions() : undefined;
	return tids.map((tid): Spending => {
		const candidates = picks
			? aroundPicks(pool.candidates, picks.get(tid))
			: pool.candidates;
		const level = getScoutingLevel(tid);
		const scored = candidates
			.filter(({ p }) => p.tid !== tid)
			.map((candidate) => scoreFor(tid, level, candidate))
			.toSorted((a, b) => b.score - a.score || a.pid - b.pid);
		const pids = scored.slice(0, getReportsPerWeek(level));
		return { tid, pids: pids.map(({ pid }) => pid) };
	});
};

const pick = <T>(items: readonly T[]) => items[randInt(0, items.length - 1)]!;

const shuffled = <T>(items: T[]) => {
	const copy = [...items];
	shuffle(copy);
	return copy;
};

const randomReports = (tids: number[]) => {
	const reports: Record<number, AiScoutingReport[]> = {};
	const teams = randInt(1, MAX_REPORT_TEAMS);
	for (let i = 0; i < teams; i++) {
		const seasons = Array.from(
			{ length: SEASONS_BACK },
			(_, back) => SEASON - back,
		);
		reports[pick(tids)] = seasons
			.filter(() => Math.random() < 0.6)
			.map((season) => ({
				season,
				precision: MIN_PRECISION + Math.random() * PRECISION_RANGE,
				count: randInt(1, MAX_REPORTS),
				first: season * REPORTS_PER_SEASON_LIMIT,
			}));
	}
	return reports;
};

const randomStats = (p: Player, tids: number[]) =>
	Array.from({ length: randInt(1, SEASONS_BACK) }, (_, i) => ({
		...p.stats[0],
		season: SEASON - i,
		tid: pick(tids),
		playoffs: false,
		gp: randInt(0, 16),
		gs: randInt(0, 16),
		min: randInt(0, 2000),
	})) as unknown as Player["stats"];

const scatterKnowledge = async (tids: number[]) => {
	for (const p of await everyone()) {
		if (Math.random() < REPORTED_SHARE) {
			await idb.cache.players.put({
				...p,
				aiScoutingReports: randomReports(tids),
			});
		}
		if (p.tid >= 0 && Math.random() < STATS_SHARE) {
			await idb.cache.players.put({ ...p, stats: randomStats(p, tids) });
		}
	}
};

const randomLevels = (tids: number[]) => {
	const equal = Math.random() < 0.2;
	const shared = randInt(MIN_LEVEL, MAX_LEVEL);
	setScoutingLevels(
		Object.fromEntries(
			tids.map((tid) => [tid, equal ? shared : randInt(MIN_LEVEL, MAX_LEVEL)]),
		),
	);
};

const allTids = () => Array.from({ length: numTeams() }, (_, tid) => tid);

const PHASES = [
	PHASE.DRAFT,
	PHASE.DRAFT_LOTTERY,
	PHASE.REGULAR_SEASON,
	PHASE.FREE_AGENCY,
] as const;

const FIRST_EXTRA_DPID = 1;
const PICK_ROUNDS = [1, 3];

const addPicks = async (numbered: boolean) => {
	let dpid = FIRST_EXTRA_DPID;
	for (const round of PICK_ROUNDS) {
		const slots = shuffled(Array.from({ length: numTeams() }, (_, i) => i + 1));
		for (const tid of allTids()) {
			const slot = slots[tid]!;
			await idb.cache.draftPicks.add({
				dpid: dpid++,
				tid,
				originalTid: tid,
				round,
				pick: numbered ? slot : 0,
				season: SEASON,
			});
		}
	}
};

const runCase = async (phase: Phase, withUser: boolean, ties: boolean) => {
	await setup(phase);
	if (phase === PHASE.DRAFT || phase === PHASE.DRAFT_LOTTERY) {
		await addPicks(phase === PHASE.DRAFT);
	}
	const everyTid = allTids();
	const tids = withUser ? everyTid : everyTid.filter((tid) => tid !== USER);
	randomLevels(everyTid);
	await scatterKnowledge(everyTid);
	await updateOvrMeanStd();
	if (ties) {
		vi.spyOn(teamPerception, "getConsensusValue").mockImplementation(
			(p) => 1 + ((p.pid ?? 0) % TIE_BUCKETS),
		);
	}
	const expected = await exhaustive(phase, tids);
	const got = await getSpending(phase, tids);
	assert.deepStrictEqual(got, expected, `${phase} ${withUser} ${ties}`);
};

describe("the weekly choice of every AI team", () => {
	afterEach(() => {
		vi.restoreAllMocks();
	});

	for (const phase of PHASES) {
		test(
			`is the one that scoring every candidate gives, in phase ${phase}, whatever the budgets, reports, days and ties`,
			async () => {
				await withSeededRandom(SEED + phase, async () => {
					for (let i = 0; i < CASES_PER_PHASE; i++) {
						await runCase(phase, i % 4 === 1, i % 3 === 2);
					}
				});
			},
			SAMPLING_TIMEOUT_MS,
		);
	}

	test("looks at only a few of the candidates a team has to choose from", async () => {
		await setup(PHASE.REGULAR_SEASON);
		const tids = allTids().filter((tid) => tid !== USER);
		randomLevels(tids);
		await updateOvrMeanStd();
		const spy = vi.spyOn(football, "getSkillVariance");
		await getSpending(PHASE.REGULAR_SEASON, tids);
		const used = spy.mock.calls.length;
		spy.mockClear();
		await exhaustive(PHASE.REGULAR_SEASON, tids);
		assert.isBelow(used, spy.mock.calls.length / 2);
	});

	test("has nothing to choose for no team", async () => {
		await setup(PHASE.REGULAR_SEASON);
		assert.deepStrictEqual(await getSpending(PHASE.REGULAR_SEASON, []), []);
	});
});
