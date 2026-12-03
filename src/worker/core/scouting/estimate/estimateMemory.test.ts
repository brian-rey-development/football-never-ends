import { beforeAll, test } from "vitest";
import { DEFAULT_LEVEL } from "@fne/football";
import { getRatingKeys, createRatingKnowledge } from "@fne/football/scouting";
import {
	estimateRatings,
	getSdContext,
	memoizedEstimate,
} from "./liveEstimator.ts";
import type { Player } from "../../../../common/types/player.ts";
import { last } from "@fne/kernel";
import { getEnv, getHeapAfterGc } from "../../../../test/helpers.ts";
import { setScoutingLevels } from "../../../../test/setScoutingLevels.ts";
import g from "../../../util/g.ts";
import {
	BENCH_USER_TID,
	makeBenchPlayers,
	setUpBenchLeague,
	withUserReports,
} from "../../../../test/scouting/estimateBenchKit.ts";
// Run with BENCH_MEMORY=1 and NODE_OPTIONS=--expose-gc. Fills what an estimate keeps and divides what the heap grew by how many of them it holds, which is what MAX_COST_PER_GENERATION and MAX_TIMELINES are sized from.
const enabled = getEnv("BENCH_MEMORY") !== undefined;

const TEAMS = [1, 2, 3, 4];
const FIRST_LEAGUE_ID = 500;

let players: Player[];

beforeAll(async () => {
	if (!enabled) {
		return;
	}
	setUpBenchLeague();
	players = await makeBenchPlayers();
});

const startLeague = (id: number) => {
	g.setWithoutSavingToDB("lid", id);
	setScoutingLevels(
		Object.fromEntries(TEAMS.map((tid) => [tid, DEFAULT_LEVEL])),
	);
	estimateRatings(players[0]!, last(players[0]!.ratings), 1, DEFAULT_LEVEL, {
		purpose: "ai",
	});
};

test.runIf(enabled)("bytes per cached estimate", () => {
	for (const [i, [label, ovrs, intervals]] of (
		[
			["AI perception, ovrs", true, false],
			["AI perception, no ovrs", false, false],
			["user view, full", true, true],
		] as const
	).entries()) {
		startLeague(FIRST_LEAGUE_ID + i);
		const start = memoizedEstimate.size();
		const before = getHeapAfterGc();
		for (const tid of TEAMS) {
			for (const p of players) {
				estimateRatings(p, last(p.ratings), tid, DEFAULT_LEVEL, {
					purpose: "ai",
					ovrs,
					intervals,
				});
			}
		}
		const entries = memoizedEstimate.size() - start;
		const bytes = (getHeapAfterGc() - before) / entries;
		console.log(
			`[bench] ${label} entries=${entries} bytesPerEntry=${Math.round(bytes)}`,
		);
	}
});

// A timeline holds a series of every rating that was read, so each is built as an estimate builds it
const buildTimelines = (batch: Player[]) => {
	for (const p of batch) {
		const context = getSdContext(p, BENCH_USER_TID, DEFAULT_LEVEL, "display");
		const knowledge = createRatingKnowledge(
			memoizedEstimate.caches.timelines,
			context,
		);
		for (const key of getRatingKeys(last(p.ratings))) {
			knowledge(key);
		}
	}
};

test.runIf(enabled)("bytes per timeline", () => {
	for (const [i, [label, make]] of (
		[
			["without reports", (p: Player) => p],
			["with 2 reports", (p: Player) => withUserReports(p, 2)],
			["with 10 reports", (p: Player) => withUserReports(p, 10)],
			["with 40 reports", (p: Player) => withUserReports(p, 40)],
		] as const
	).entries()) {
		startLeague(FIRST_LEAGUE_ID + 10 + i);
		const batch = players.map(make);
		const start = memoizedEstimate.caches.timelines.size();
		const before = getHeapAfterGc();
		buildTimelines(batch);
		const timelines = memoizedEstimate.caches.timelines.size() - start;
		const bytes = (getHeapAfterGc() - before) / timelines;
		console.log(
			`[bench] timeline ${label} timelines=${timelines} bytesPerTimeline=${Math.round(bytes)}`,
		);
	}
});
