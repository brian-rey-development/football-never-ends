import { assert, beforeEach, describe, test, vi } from "vitest";
import { DEFAULT_LEVEL } from "@fne/football";
import { PHASE } from "../../common/constants.ts";
import type { AiScoutingClock } from "../../common/types/player.ts";
import {
	DAYS_PER_WEEK,
	FREE_AGENCY_DAYS_PER_WEEK,
	getReportsPerWeek,
} from "../../common/scoutingReports.ts";
import { idb } from "../../worker/db/idb.ts";
import g from "../../worker/util/g.ts";
import local from "../../worker/util/local.ts";
import { loadScoutingLevels } from "../../worker/core/scouting/estimate/levels.ts";
import {
	advanceAiDay,
	ensureAiReports,
} from "../../worker/core/scouting/aiSchedule.ts";
import * as aiSelection from "../../worker/core/scouting/aiSelection.ts";
import {
	AI_TID,
	reportedBy,
	setup,
	totalReportsBy,
	USER,
} from "./aiReportsKit.ts";
import {
	EMPTY_SCOUTING,
	saveTeamScouting,
} from "../../worker/core/scouting/state.ts";
import loadGameAttributes from "../../worker/core/league/loadGameAttributes.ts";
import { advancePhase } from "../../worker/core/scouting/deliver.ts";
import { advanceDay } from "../../worker/core/scouting/deliver.ts";
import { getCapacity } from "../../worker/core/scouting/state.ts";

const PER_WEEK = () => getReportsPerWeek(DEFAULT_LEVEL);

// Days a phase is played for in the test of a whole season, a couple of weeks and a few days over, and the 30 days of free agency
const SEASON_PHASES = [
	{ phase: PHASE.PRESEASON, days: 0 },
	{ phase: PHASE.REGULAR_SEASON, days: 2 * DAYS_PER_WEEK + 3 },
	{ phase: PHASE.AFTER_TRADE_DEADLINE, days: 2 * DAYS_PER_WEEK + 3 },
	{ phase: PHASE.PLAYOFFS, days: DAYS_PER_WEEK + 1 },
	{ phase: PHASE.DRAFT_LOTTERY, days: 0 },
	{ phase: PHASE.DRAFT, days: 0 },
	{ phase: PHASE.AFTER_DRAFT, days: 0 },
	{ phase: PHASE.RESIGN_PLAYERS, days: 0 },
	{ phase: PHASE.FREE_AGENCY, days: 30 },
];

const playSeason = async () => {
	for (const { phase, days } of SEASON_PHASES) {
		g.setWithoutSavingToDB("phase", phase as 0);
		await advancePhase();
		for (let day = 0; day < days; day++) {
			await advanceDay();
		}
	}
};

const getUserWeeks = async () =>
	(await idb.cache.teams.get(USER))!.scouting!.week;

describe("when the AI files its reports", () => {
	beforeEach(() => setup(PHASE.DRAFT));

	test("a league loaded in a phase with no reports gets them once, however often it asks", async () => {
		await ensureAiReports();
		const first = await totalReportsBy(AI_TID);
		assert.strictEqual(first, PER_WEEK());
		await ensureAiReports();
		await ensureAiReports();
		assert.strictEqual(await totalReportsBy(AI_TID), first);
	});

	test("a new phase is given its week, and asking again does not give it another", async () => {
		g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
		await ensureAiReports();
		g.setWithoutSavingToDB("phase", PHASE.PLAYOFFS);
		await ensureAiReports();
		assert.strictEqual(await totalReportsBy(AI_TID), 2 * PER_WEEK());
		await ensureAiReports();
		assert.strictEqual(await totalReportsBy(AI_TID), 2 * PER_WEEK());
	});

	test("a week of days in free agency is a week of reports, and a day of it is not", async () => {
		g.setWithoutSavingToDB("phase", PHASE.FREE_AGENCY);
		await ensureAiReports();
		const afterPhase = await totalReportsBy(AI_TID);
		for (let day = 1; day < FREE_AGENCY_DAYS_PER_WEEK; day++) {
			await advanceAiDay();
		}
		assert.strictEqual(await totalReportsBy(AI_TID), afterPhase);
		await advanceAiDay();
		assert.strictEqual(await totalReportsBy(AI_TID), afterPhase + PER_WEEK());
	});

	test("a week in the season is as many days as the sport plays between game weeks", async () => {
		g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
		await ensureAiReports();
		for (let day = 1; day <= DAYS_PER_WEEK; day++) {
			await advanceAiDay();
			const weeks = day === DAYS_PER_WEEK ? 2 : 1;
			assert.strictEqual(
				await totalReportsBy(AI_TID),
				PER_WEEK() * weeks,
				`day ${day}`,
			);
		}
	});

	test("the days of a week are counted in the league and not in the worker", async () => {
		g.setWithoutSavingToDB("phase", PHASE.FREE_AGENCY);
		await ensureAiReports();
		for (let day = 1; day < FREE_AGENCY_DAYS_PER_WEEK; day++) {
			await advanceAiDay();
		}
		const counted = g.get("aiScoutingClock");
		assert.strictEqual(counted.days, FREE_AGENCY_DAYS_PER_WEEK - 1);
		const before = await totalReportsBy(AI_TID);
		g.setWithoutSavingToDB("aiScoutingClock", { ...counted });
		await advanceAiDay();
		assert.strictEqual(await totalReportsBy(AI_TID), before + PER_WEEK());
	});

	test("the clock is saved with the league and read back when it is loaded", async () => {
		g.setWithoutSavingToDB("phase", PHASE.FREE_AGENCY);
		await ensureAiReports();
		await advanceAiDay();
		const saved = (await idb.cache.gameAttributes.get("aiScoutingClock"))!;
		assert.deepStrictEqual(saved.value, g.get("aiScoutingClock"));
		const clock = saved.value as AiScoutingClock;
		assert.strictEqual(clock.days, 1);
		assert.strictEqual(clock.phase, PHASE.FREE_AGENCY);
	});

	test("a league that is loaded again carries on with the clock it saved, and files nothing twice", async () => {
		g.setWithoutSavingToDB("phase", PHASE.FREE_AGENCY);
		await ensureAiReports();
		await advanceAiDay();
		const saved = structuredClone(g.get("aiScoutingClock"));
		const before = await totalReportsBy(AI_TID);
		g.setWithoutSavingToDB("aiScoutingClock", {
			season: -1,
			phase: -1,
			days: 0,
		});
		await loadGameAttributes();
		assert.deepStrictEqual(g.get("aiScoutingClock"), saved);
		await ensureAiReports();
		assert.strictEqual(await totalReportsBy(AI_TID), before);
	});

	test("nothing is filed when estimates are exact", async () => {
		g.setWithoutSavingToDB("godMode", true);
		await ensureAiReports();
		assert.lengthOf(await reportedBy(AI_TID), 0);
		g.setWithoutSavingToDB("godMode", false);
	});
});

describe("the user's scouts and the AI teams keep one schedule", () => {
	beforeEach(async () => {
		await setup(PHASE.PRESEASON);
		await saveTeamScouting(USER, EMPTY_SCOUTING);
		await loadScoutingLevels([USER, AI_TID]);
	});

	test("over a season both have as many weeks, in every phase", async () => {
		await playSeason();
		const userWeeks = await getUserWeeks();
		const aiWeeks = (await totalReportsBy(AI_TID)) / PER_WEEK();
		assert.isAbove(userWeeks, SEASON_PHASES.length);
		assert.strictEqual(aiWeeks, userWeeks);
	});

	test("a week of either has the same capacity at the same budget", async () => {
		const user = getCapacity(EMPTY_SCOUTING, DEFAULT_LEVEL);
		await ensureAiReports();
		assert.strictEqual(await totalReportsBy(AI_TID), user.perWeek);
	});
});

describe("when the AI files its reports and one of them fails", () => {
	beforeEach(() => setup(PHASE.FREE_AGENCY));

	const failSpending = () =>
		vi.spyOn(aiSelection, "getSpending").mockRejectedValue(new Error("boom"));

	test("the phase carries on, with the clock written and no report filed", async () => {
		const spy = failSpending();
		try {
			await ensureAiReports();
			assert.strictEqual(g.get("aiScoutingClock").phase, PHASE.FREE_AGENCY);
			assert.isDefined(g.get("aiScoutingClock").failed);
			const saved = await idb.cache.gameAttributes.get("aiScoutingClock");
			assert.deepStrictEqual(saved!.value, g.get("aiScoutingClock"));
			assert.strictEqual(await totalReportsBy(AI_TID), 0);
			assert.strictEqual(spy.mock.calls.length, 1);
		} finally {
			spy.mockRestore();
		}
	});

	test("the same week is not tried again by everyone who asks, and the next one is", async () => {
		const spy = failSpending();
		try {
			await ensureAiReports();
			await ensureAiReports();
			for (let day = 1; day < FREE_AGENCY_DAYS_PER_WEEK; day++) {
				await advanceAiDay();
			}
			assert.strictEqual(spy.mock.calls.length, 1);
			await advanceAiDay();
			assert.strictEqual(spy.mock.calls.length, 2);
		} finally {
			spy.mockRestore();
		}
	});

	test("a week that failed is filed once the failure is gone, in the next week, and never twice", async () => {
		const spy = failSpending();
		await ensureAiReports();
		spy.mockRestore();
		for (let day = 1; day <= FREE_AGENCY_DAYS_PER_WEEK; day++) {
			await advanceAiDay();
		}
		assert.strictEqual(await totalReportsBy(AI_TID), PER_WEEK());
		g.setWithoutSavingToDB("aiScoutingClock", {
			...g.get("aiScoutingClock"),
			days: 0,
			week: g.get("aiScoutingClock").week! - 1,
		});
		const before = await totalReportsBy(AI_TID);
		await advanceAiDay();
		await advanceAiDay();
		assert.strictEqual(await totalReportsBy(AI_TID), before);
	});

	test("the user's day goes on when the AI's week fails", async () => {
		await saveTeamScouting(USER, EMPTY_SCOUTING);
		const spy = failSpending();
		const errors = vi.spyOn(console, "error").mockImplementation(() => {});
		try {
			await advancePhase();
			for (let day = 0; day < FREE_AGENCY_DAYS_PER_WEEK; day++) {
				await advanceDay();
			}
			assert.strictEqual(await getUserWeeks(), 2);
			assert.isAbove(errors.mock.calls.length, 0);
		} finally {
			spy.mockRestore();
			errors.mockRestore();
		}
	});
});

describe("a user team the AI is running", () => {
	beforeEach(async () => {
		await setup(PHASE.REGULAR_SEASON);
		await loadScoutingLevels([USER, AI_TID]);
	});

	test("files reports like any AI team during auto play, and not otherwise", async () => {
		await ensureAiReports();
		assert.strictEqual(await totalReportsBy(USER), 0);
		local.autoPlayUntil = {
			season: g.get("season") + 1,
			phase: PHASE.PLAYOFFS,
			start: Date.now(),
			resolve: () => {},
			reject: () => {},
		};
		try {
			g.setWithoutSavingToDB("phase", PHASE.PLAYOFFS);
			await ensureAiReports();
			assert.strictEqual(await totalReportsBy(USER), PER_WEEK());
		} finally {
			local.autoPlayUntil = undefined;
		}
	});

	test("files reports in spectator mode too", async () => {
		g.setWithoutSavingToDB("spectator", true);
		try {
			await ensureAiReports();
			assert.strictEqual(await totalReportsBy(USER), PER_WEEK());
		} finally {
			g.setWithoutSavingToDB("spectator", false);
		}
	});
});
