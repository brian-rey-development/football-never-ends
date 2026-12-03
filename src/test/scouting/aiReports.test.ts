import { assert, beforeEach, describe, test, vi } from "vitest";
import { DEFAULT_LEVEL, MAX_LEVEL } from "@fne/football";
import { getSdContext } from "../../worker/core/scouting/estimate/liveEstimator.ts";
import { PHASE, PLAYER } from "../../common/constants.ts";
import {
	AI_CANDIDATE_POOL,
	AI_DRAFT_HALF_WINDOW,
	getReportsPerWeek,
} from "../../common/scoutingReports.ts";
import type { Player } from "../../common/types/player.ts";
import { setScoutingLevels } from "../setScoutingLevels.ts";
import { idb } from "../../worker/db/idb.ts";
import g from "../../worker/util/g.ts";
import * as teamPerception from "../../worker/core/player/teamPerception.ts";
import {
	AI_PICK,
	AI_TID,
	everyone,
	fileAWeek,
	countOf,
	marketRank,
	numTeams,
	OTHER_AI_TID,
	reportedBy,
	setup,
	spendWeeks,
	totalReportsBy,
	WEEKS_IN_SEASON,
} from "./aiReportsKit.ts";
import {
	getOverview,
	getPlayerSummary,
} from "../../worker/core/scouting/summary.ts";

describe("AI draft reports", () => {
	beforeEach(() => setup(PHASE.DRAFT));

	test("a team spends its week on prospects around its pick and nobody else's", async () => {
		await fileAWeek();
		const rank = await marketRank();
		const reported = await reportedBy(AI_TID);
		assert.lengthOf(reported, getReportsPerWeek(DEFAULT_LEVEL));
		for (const p of reported) {
			assert.strictEqual(p.tid, PLAYER.UNDRAFTED);
			assert.isAtMost(
				Math.abs(rank.get(p.pid)! - AI_PICK),
				AI_DRAFT_HALF_WINDOW,
			);
		}
		assert.lengthOf(await reportedBy(OTHER_AI_TID), 0);
	});

	test("a team with better scouts files more reports", async () => {
		setScoutingLevels({ [AI_TID]: MAX_LEVEL });
		await fileAWeek();
		assert.lengthOf(await reportedBy(AI_TID), getReportsPerWeek(MAX_LEVEL));
		assert.isAbove(
			getReportsPerWeek(MAX_LEVEL),
			getReportsPerWeek(DEFAULT_LEVEL),
		);
	});

	test("each report adds the team's evidence, and nobody else's", async () => {
		const before = await everyone();
		await fileAWeek();
		for (const p of await reportedBy(AI_TID)) {
			const old = before.find((q) => q.pid === p.pid)!;
			const level = DEFAULT_LEVEL;
			assert.isAbove(
				getSdContext(p, AI_TID, level, "ai").reportPrecision,
				getSdContext(old, AI_TID, level, "ai").reportPrecision,
			);
			assert.strictEqual(
				getSdContext(p, OTHER_AI_TID, level, "ai").reportHistory,
				getSdContext(old, OTHER_AI_TID, level, "ai").reportHistory,
			);
		}
	});

	test("the second week goes to players still unknown, because a reported one is less uncertain", async () => {
		await fileAWeek();
		const first = new Set((await reportedBy(AI_TID)).map((p) => p.pid));
		await fileAWeek();
		const second = await reportedBy(AI_TID);
		assert.isAbove(second.length, first.size);
		const twice = second.filter((p) => countOf(p, AI_TID) > 1);
		assert.isBelow(twice.length, first.size);
	});

	test("never tells the user and never shows in what the user sees", async () => {
		await fileAWeek();
		assert.lengthOf(await idb.cache.events.getAll(), 0);
		for (const p of await everyone()) {
			assert.isUndefined(p.scoutingReports);
		}
	});

	test("the user's overview and player page show none of them", async () => {
		await fileAWeek();
		const [reported] = await reportedBy(AI_TID);
		const summary = await getPlayerSummary(reported!);
		assert.strictEqual(summary.reports, 0);
		assert.isUndefined(summary.latest);
		assert.lengthOf((await getOverview()).reports, 0);
	});
});

describe("AI draft reports in a league whose lottery has not been run", () => {
	beforeEach(() => setup(PHASE.DRAFT_LOTTERY, 0));

	test("a pick with no number is placed by the record of its team, so the team still reports around it", async () => {
		await fileAWeek();
		const rank = await marketRank();
		const slot = AI_TID + 1 + numTeams();
		const reported = await reportedBy(AI_TID);
		assert.lengthOf(reported, getReportsPerWeek(DEFAULT_LEVEL));
		for (const p of reported) {
			assert.isAtMost(Math.abs(rank.get(p.pid)! - slot), AI_DRAFT_HALF_WINDOW);
		}
	});
});

describe("AI free agent reports", () => {
	beforeEach(() => setup(PHASE.FREE_AGENCY));

	test("every team looks at the free agents the market rates highest", async () => {
		await fileAWeek();
		const reported = await reportedBy(AI_TID);
		assert.lengthOf(reported, getReportsPerWeek(DEFAULT_LEVEL));
		for (const p of reported) {
			assert.strictEqual(p.tid, PLAYER.FREE_AGENT);
		}
	});
});

describe("AI trade target reports", () => {
	beforeEach(() => setup(PHASE.REGULAR_SEASON));

	test("go to players on other teams, never to his own", async () => {
		await fileAWeek();
		for (const p of await reportedBy(AI_TID)) {
			assert.notStrictEqual(p.tid, AI_TID);
		}
		assert.strictEqual(
			await totalReportsBy(AI_TID),
			getReportsPerWeek(DEFAULT_LEVEL),
		);
	});

	test("choose among the best of the market only, and among the class that is drafted next", async () => {
		const stub = vi.spyOn(teamPerception, "getConsensusValue");
		stub.mockReturnValue(1);
		try {
			await spendWeeks(WEEKS_IN_SEASON);
		} finally {
			stub.mockRestore();
		}
		const all = await everyone();
		const best = (players: Player[]) =>
			new Set(
				players
					.map((p) => p.pid)
					.toSorted((a, b) => a - b)
					.slice(0, AI_CANDIDATE_POOL),
			);
		const pool = new Set([
			...best(all.filter((p) => p.tid >= 0)),
			...best(all.filter((p) => p.tid === PLAYER.UNDRAFTED)),
		]);
		const reported = await reportedBy(AI_TID);
		for (const p of reported) {
			assert.isTrue(pool.has(p.pid));
		}
		assert.isTrue(reported.some((p) => p.tid === PLAYER.UNDRAFTED));
	});

	test("nothing is spent when estimates are exact", async () => {
		g.setWithoutSavingToDB("godMode", true);
		await fileAWeek();
		assert.lengthOf(await reportedBy(AI_TID), 0);
		g.setWithoutSavingToDB("godMode", false);
	});
});
