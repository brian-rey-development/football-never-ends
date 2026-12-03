import { assert, beforeEach, describe, test } from "vitest";
import { DEFAULT_LEVEL, MAX_LEVEL } from "@fne/football";
import {
	AI_REPORT_MEMORY_SEASONS,
	REPORTS_PER_SEASON_LIMIT,
	parseReports,
} from "@fne/football/scouting";
import {
	getSdContext,
	skillVariance,
} from "../../worker/core/scouting/estimate/liveEstimator.ts";
import { PHASE } from "../../common/constants.ts";
import {
	getReportPrecision,
	getReportsPerWeek,
} from "../../common/scoutingReports.ts";
import type { AiScoutingReport } from "@fne/football/scouting";
import { makeAiReports } from "../helpers.ts";
import { idb } from "../../worker/db/idb.ts";
import g from "../../worker/util/g.ts";
import { loadScoutingLevels } from "../../worker/core/scouting/estimate/levels.ts";
import {
	addReport,
	planSpending,
} from "../../worker/core/scouting/aiStorage.ts";
import {
	AI_TID,
	everyone,
	makePlayer,
	OLD_PLAYER_AGE,
	OTHER_AI_TID,
	REPORTS_IN_A_SEASON,
	reportsOf,
	ROSTERED_PID_START,
	SEASON,
	setup,
	spendWeeks,
	totalReportsBy,
	WEEKS_FOR_REPEATS,
} from "./aiReportsKit.ts";
import type { Spending } from "../../worker/core/scouting/aiSelection.ts";

const storeSpending = async (spending: Spending[]) => {
	await idb.cache.players.putAll(await planSpending(spending));
};

const PRECISION = 0.02;
const BAD_COUNT = 1e9;

const numbersOf = (reports: readonly AiScoutingReport[]) =>
	reports.flatMap((report) =>
		Array.from({ length: report.count }, (_, i) => report.first + i),
	);

describe("what AI teams keep of their reports", () => {
	test("a team's reports of a season are one entry, and every report has a number of its own, whatever order their worth came in", () => {
		let reports = addReport([], SEASON, PRECISION);
		reports = addReport(reports, SEASON, PRECISION + 0.01);
		reports = addReport(reports, SEASON, PRECISION);
		reports = addReport(reports, SEASON + 1, PRECISION);
		reports = addReport(reports, SEASON + 1, PRECISION + 0.01);
		assert.lengthOf(reports, 2);
		const numbers = numbersOf(reports);
		assert.lengthOf(numbers, 5);
		assert.lengthOf(new Set(numbers), 5);
	});

	test("folding reports keeps what they add together", () => {
		let reports = addReport([], SEASON, PRECISION);
		reports = addReport(reports, SEASON, PRECISION + 0.03);
		reports = addReport(reports, SEASON, PRECISION + 0.06);
		const [entry] = reports;
		assert.strictEqual(entry!.count, 3);
		assert.closeTo(
			entry!.precision * entry!.count,
			3 * PRECISION + 0.09,
			1e-12,
		);
	});

	test("no team can file more than a season's numbers", () => {
		let reports = addReport([], SEASON, PRECISION);
		reports = [{ ...reports[0]!, count: REPORTS_PER_SEASON_LIMIT }];
		assert.strictEqual(
			addReport(reports, SEASON, PRECISION)[0]!.count,
			REPORTS_PER_SEASON_LIMIT,
		);
	});

	test("the number of a report does not depend on the older ones, which are dropped", async () => {
		await setup(PHASE.REGULAR_SEASON);
		const pid = ROSTERED_PID_START + OTHER_AI_TID;
		await loadScoutingLevels([AI_TID]);
		await storeSpending([{ tid: AI_TID, pids: [pid] }]);
		g.setWithoutSavingToDB("season", SEASON + AI_REPORT_MEMORY_SEASONS + 1);
		await loadScoutingLevels([AI_TID]);
		await storeSpending([{ tid: AI_TID, pids: [pid] }]);
		const kept = reportsOf((await idb.cache.players.get(pid))!, AI_TID);
		assert.lengthOf(kept, 1);
		assert.strictEqual(kept[0]!.season, g.get("season"));
		assert.strictEqual(
			kept[0]!.first,
			g.get("season") * REPORTS_PER_SEASON_LIMIT,
		);
	});

	test("a report as old as a team keeps them moves the sd of what the team knows by under half a percent, however many there were", async () => {
		await setup(PHASE.REGULAR_SEASON);
		await loadScoutingLevels([AI_TID]);
		const p = makePlayer(
			ROSTERED_PID_START + OTHER_AI_TID,
			OTHER_AI_TID,
			SEASON - AI_REPORT_MEMORY_SEASONS - 3,
			OLD_PLAYER_AGE,
		);
		const reported = {
			...p,
			aiScoutingReports: makeAiReports(AI_TID, getReportPrecision(MAX_LEVEL), {
				season: SEASON - AI_REPORT_MEMORY_SEASONS,
				count: REPORTS_IN_A_SEASON,
			}),
		};
		const sdOf = (player: typeof p) =>
			Math.sqrt(skillVariance(getSdContext(player, AI_TID, MAX_LEVEL, "ai")));
		assert.closeTo(sdOf(reported) / sdOf(p), 1, 0.005);
	});

	test("with a budget that does not change, a team has exactly one entry for each season it filed in, after any number of weeks", async () => {
		await setup(PHASE.REGULAR_SEASON);
		await spendWeeks(WEEKS_FOR_REPEATS);
		const players = await everyone();
		for (const p of players) {
			assert.isAtMost(reportsOf(p, AI_TID).length, 1);
		}
		const entries = players.reduce(
			(total, p) => total + reportsOf(p, AI_TID).length,
			0,
		);
		assert.isAbove(entries, 0);
		assert.strictEqual(
			await totalReportsBy(AI_TID),
			WEEKS_FOR_REPEATS * getReportsPerWeek(DEFAULT_LEVEL),
		);
	});
});

describe("what is read of reports kept in a league file", () => {
	beforeEach(() => setup(PHASE.REGULAR_SEASON));

	const contextWith = (stored: unknown) => {
		const p = makePlayer(
			ROSTERED_PID_START + OTHER_AI_TID,
			OTHER_AI_TID,
			SEASON - 3,
		);
		const imported = { ...p };
		Reflect.set(imported, "aiScoutingReports", { [AI_TID]: stored });
		return getSdContext(imported, AI_TID, DEFAULT_LEVEL, "ai");
	};

	const good = { season: SEASON, precision: PRECISION, count: 2, first: 0 };

	test("a good entry is read", () => {
		const context = contextWith([good]);
		assert.lengthOf(parseReports(context.reportHistory), 1);
		assert.closeTo(context.reportPrecision, 2 * PRECISION, 1e-12);
	});

	const bad: [string, unknown][] = [
		["a count below one", [{ ...good, count: -1 }]],
		["a count of zero", [{ ...good, count: 0 }]],
		["a count of a billion", [{ ...good, count: BAD_COUNT }]],
		["a count with a fraction", [{ ...good, count: 1.5 }]],
		["a season that is not a number", [{ ...good, season: Number.NaN }]],
		["a number that is not finite", [{ ...good, first: Infinity }]],
		["a precision that is not a number", [{ ...good, precision: Number.NaN }]],
		["a season older than a team keeps", [{ ...good, season: SEASON - 40 }]],
		["a season that has not come", [{ ...good, season: SEASON + 1 }]],
		["an entry that is null", [null]],
		["an entry that is a number", [3]],
		["the old format, which was an object and not a list", { 0: good }],
		["a text", "reports"],
	];

	for (const [name, stored] of bad) {
		test(`${name} is dropped, and nothing throws`, () => {
			const context = contextWith(stored);
			assert.strictEqual(context.reportHistory, "");
			assert.strictEqual(context.reportPrecision, 0);
			assert.isTrue(Number.isFinite(skillVariance(context)));
		});
	}

	test("entries of one season are read as one, with what they add together", () => {
		const other = { ...good, precision: PRECISION * 3, count: 3, first: 5 };
		const context = contextWith([good, other]);
		const [read] = parseReports(context.reportHistory);
		assert.lengthOf(parseReports(context.reportHistory), 1);
		assert.strictEqual(read!.count, 5);
		assert.closeTo(
			context.reportPrecision,
			2 * PRECISION + 9 * PRECISION,
			1e-12,
		);
	});

	test("a season is never read as more reports than it can hold", () => {
		const full = { ...good, count: REPORTS_PER_SEASON_LIMIT };
		const context = contextWith([full, full]);
		const [read] = parseReports(context.reportHistory);
		assert.strictEqual(read!.count, REPORTS_PER_SEASON_LIMIT);
	});

	test("one bad entry among good ones leaves the good ones", () => {
		const context = contextWith([good, { ...good, count: -1 }]);
		assert.lengthOf(parseReports(context.reportHistory), 1);
	});
});
