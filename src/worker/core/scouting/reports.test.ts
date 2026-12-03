import { assert, beforeEach, describe, test } from "vitest";
import { setScoutingLevels } from "../../../test/setScoutingLevels.ts";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import { RATINGS, DEFAULT_LEVEL, MAX_LEVEL } from "@fne/football";
import { estimateRatings } from "./estimate/liveEstimator.ts";
import {
	DAYS_PER_WEEK,
	getReportPrecision,
	getReportsPerWeek,
} from "../../../common/scoutingReports.ts";
import { last } from "@fne/kernel";
import {
	makeScoutingReport,
	mockIDBLeague,
	resetCache,
	resetG,
} from "../../../test/helpers.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import develop from "../player/develop.ts";
import type { Player } from "../../../common/types/player.ts";
import scoutingReportsView from "../../views/scoutingReports.ts";
import { buildReportInput } from "./reportInput.ts";
import { generateReportText } from "./reportText.ts";
import playerGenerate from "../player/generate.ts";
import { advancePhase } from "./deliver.ts";
import { advanceDay } from "./deliver.ts";
import { requestReport } from "./requests.ts";
import { cancelReport } from "./requests.ts";
import type { getOverview } from "./summary.ts";
import { getPlayerSummary } from "./summary.ts";
import teamGenerate from "../team/generate.ts";

const USER_TID = 0;
const OTHER_TID = 5;
const PROSPECT_PID = 100;
const NUM_PROSPECTS = 12;
const OWN_PID = 1;
const LEVEL_CHECKS = [1, 34, 67, MAX_LEVEL];

const setLevel = (level: number) => {
	setScoutingLevels({ [USER_TID]: level });
};

const makePlayer = (pid: number, tid: number, age: number) => {
	const p = playerGenerate(tid, age, g.get("season"), false);
	develop(p, 0);
	return { ...p, pid };
};

const getPlayer = async (pid: number) => {
	const p = await idb.cache.players.get(pid);
	assert.isDefined(p);
	return p as Player;
};

const getScouting = async () => (await idb.cache.teams.get(USER_TID))!.scouting;

// A report is worth more on a rating its scouts agreed on, so one rating can gain more or less than the average, and the mean over every rating is what a report is worth
const meanSdOf = async (pid: number) => {
	const p = await getPlayer(pid);
	const { sds } = estimateRatings(p, last(p.ratings), USER_TID, DEFAULT_LEVEL, {
		purpose: "display",
		ovrs: false,
	});
	const values = Object.values(sds).filter((sd) => sd > 0);
	return values.reduce((a, b) => a + b, 0) / values.length;
};

beforeEach(async () => {
	resetG();
	g.setWithoutSavingToDB("lid", 1);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	const players = [makePlayer(OWN_PID, USER_TID, 25)];
	for (let i = 0; i < NUM_PROSPECTS; i++) {
		players.push(makePlayer(PROSPECT_PID + i, PLAYER.UNDRAFTED, 21));
	}
	players.push(makePlayer(PROSPECT_PID + NUM_PROSPECTS, OTHER_TID, 27));
	await resetCache({
		players,
		teams: helpers.getTeamsDefault().map(teamGenerate),
	});
	idb.league = mockIDBLeague();
	setLevel(DEFAULT_LEVEL);
});

describe("capacity", () => {
	test("runs from the minimum at the lowest level to the maximum at the highest", () => {
		assert.strictEqual(getReportsPerWeek(1), 2);
		assert.strictEqual(getReportsPerWeek(MAX_LEVEL), 8);
		const table = LEVEL_CHECKS.map((level) => getReportsPerWeek(level));
		for (let i = 1; i < table.length; i++) {
			assert.isAtLeast(table[i]!, table[i - 1]!);
		}
	});

	test("better scouts add more precision per report", () => {
		assert.isAbove(getReportPrecision(MAX_LEVEL), getReportPrecision(1));
		assert.isAbove(getReportPrecision(1), 0);
	});

	test("requests stop at the weekly capacity", async () => {
		setLevel(1);
		const capacity = getReportsPerWeek(1);
		for (let i = 0; i < capacity; i++) {
			const result = await requestReport(PROSPECT_PID + i);
			assert.isTrue(result.success);
		}
		const over = await requestReport(PROSPECT_PID + capacity);
		assert.isFalse(over.success);
		assert.strictEqual((await getScouting())!.used, capacity);
	});
});

describe("requests", () => {
	test("pending requests are stored on the team and nothing is delivered yet", async () => {
		const result = await requestReport(PROSPECT_PID);
		assert.isTrue(result.success);
		const state = await getScouting();
		assert.deepStrictEqual(
			state!.pending.map((req) => req.pid),
			[PROSPECT_PID],
		);
		assert.isUndefined((await getPlayer(PROSPECT_PID)).scoutingReports);
	});

	test("a player on the user's own team cannot be scouted", async () => {
		const result = await requestReport(OWN_PID);
		assert.isFalse(result.success);
	});

	test("the same player cannot be requested twice", async () => {
		await requestReport(PROSPECT_PID);
		const again = await requestReport(PROSPECT_PID);
		assert.isFalse(again.success);
	});

	test("cancelling in the same week gives the capacity back", async () => {
		await requestReport(PROSPECT_PID);
		await cancelReport(PROSPECT_PID);
		const state = await getScouting();
		assert.strictEqual(state!.used, 0);
		assert.lengthOf(state!.pending, 0);
	});

	test("scouting is off in god mode", async () => {
		g.setWithoutSavingToDB("godMode", true);
		try {
			const result = await requestReport(PROSPECT_PID);
			assert.isFalse(result.success);
		} finally {
			g.setWithoutSavingToDB("godMode", false);
		}
	});
});

describe("rejections leave the state alone", () => {
	const expectRejected = async (pid: number) => {
		const before = await getScouting();
		const result = await requestReport(pid);
		assert.isFalse(result.success);
		assert.deepStrictEqual(await getScouting(), before);
	};

	test("a retired player can't be scouted", async () => {
		const p = await getPlayer(PROSPECT_PID);
		await idb.cache.players.put({ ...p, tid: PLAYER.RETIRED });
		await expectRejected(PROSPECT_PID);
	});

	test("an unknown player can't be scouted", async () => {
		await expectRejected(999999);
	});

	test("the second request for a player waits for the first", async () => {
		await requestReport(PROSPECT_PID);
		await expectRejected(PROSPECT_PID);
	});

	test("a request over capacity is turned down", async () => {
		setLevel(1);
		const capacity = getReportsPerWeek(1);
		for (let i = 0; i < capacity; i++) {
			await requestReport(PROSPECT_PID + i);
		}
		await expectRejected(PROSPECT_PID + capacity);
	});

	test("multi team mode and spectator mode turn requests down", async () => {
		g.setWithoutSavingToDB("userTids", [USER_TID, OTHER_TID]);
		await expectRejected(PROSPECT_PID);
		g.setWithoutSavingToDB("userTids", [USER_TID]);

		g.setWithoutSavingToDB("spectator", true);
		await expectRejected(PROSPECT_PID);
		g.setWithoutSavingToDB("spectator", false);
	});

	test("cancelling something that was never requested fails", async () => {
		const result = await cancelReport(PROSPECT_PID);
		assert.isFalse(result.success);
	});

	test("cancelling in a later week keeps the capacity spent", async () => {
		await requestReport(PROSPECT_PID);
		await advancePhase();
		await requestReport(PROSPECT_PID + 1);
		const state = await getScouting();
		const stale = { ...state!, week: state!.week + 1 };
		await idb.cache.teams.put({
			...(await idb.cache.teams.get(USER_TID))!,
			scouting: stale,
		});
		await cancelReport(PROSPECT_PID + 1);
		assert.strictEqual((await getScouting())!.used, stale.used);
	});
});

describe("overlapping updates", () => {
	test("a request made while a delivery runs is not overwritten by it", async () => {
		await requestReport(PROSPECT_PID);
		const [, request] = await Promise.all([
			advanceDay(),
			requestReport(PROSPECT_PID + 1),
		]);
		assert.isTrue(request.success);
		const state = await getScouting();
		assert.deepStrictEqual(
			state!.pending.map((req) => req.pid),
			[PROSPECT_PID + 1],
		);
		assert.strictEqual(state!.used, 1);
		assert.lengthOf((await getPlayer(PROSPECT_PID)).scoutingReports!, 1);
	});

	test("a cancel made while a delivery runs is not undone by it", async () => {
		await requestReport(PROSPECT_PID);
		await requestReport(PROSPECT_PID + 1);
		await Promise.all([advanceDay(), cancelReport(PROSPECT_PID + 1)]);
		assert.lengthOf((await getScouting())!.pending, 0);
	});

	test("the delivery keeps other changes made to the team meanwhile", async () => {
		await requestReport(PROSPECT_PID);
		const delivery = advanceDay();
		const t = (await idb.cache.teams.get(USER_TID))!;
		await idb.cache.teams.put({ ...t, region: "Elsewhere" });
		await delivery;
		assert.strictEqual(
			(await idb.cache.teams.get(USER_TID))!.region,
			"Elsewhere",
		);
	});
});

describe("delivered", () => {
	test("a player can be scouted again once the first report arrived", async () => {
		await requestReport(PROSPECT_PID);
		await advanceDay();
		const again = await requestReport(PROSPECT_PID);
		assert.isTrue(again.success);
	});

	test("the notification escapes the player's name", async () => {
		const p = await getPlayer(PROSPECT_PID);
		await idb.cache.players.put({ ...p, firstName: "<b>Bad</b>" });
		await requestReport(PROSPECT_PID);
		await advanceDay();
		const events = await idb.cache.events.getAll();
		const text = events.find((e) => e.type === "scoutingReport")!.text;
		assert.notInclude(text, "<b>");
		assert.include(text, "&lt;b&gt;Bad&lt;/b&gt;");
	});
});

describe("delivery", () => {
	test("a report is delivered on the next day, with precision, text and an event", async () => {
		await requestReport(PROSPECT_PID);
		const delivered = await advanceDay();
		assert.isTrue(delivered);

		const p = await getPlayer(PROSPECT_PID);
		assert.lengthOf(p.scoutingReports!, 1);
		const report = p.scoutingReports![0]!;
		assert.strictEqual(report.tid, USER_TID);
		assert.strictEqual(report.precision, getReportPrecision(DEFAULT_LEVEL));
		assert.isAbove(report.text.length, 0);
		assert.isAtMost(
			report.after.ovrRange[1] - report.after.ovrRange[0],
			report.before.ovrRange[1] - report.before.ovrRange[0],
		);
		assert.lengthOf((await getScouting())!.pending, 0);

		const events = await idb.cache.events.getAll();
		const reportEvents = events.filter((e) => e.type === "scoutingReport");
		assert.lengthOf(reportEvents, 1);
		assert.deepStrictEqual(reportEvents[0]!.pids, [PROSPECT_PID]);
	});

	test("a new day in season starts a new week once enough days have passed", async () => {
		await requestReport(PROSPECT_PID);
		for (let day = 0; day < DAYS_PER_WEEK; day++) {
			await advanceDay();
		}
		assert.strictEqual((await getScouting())!.used, 0);
	});

	test("offseason days deliver but only a phase step starts a new week", async () => {
		g.setWithoutSavingToDB("phase", PHASE.FREE_AGENCY);
		setLevel(DEFAULT_LEVEL);
		await requestReport(PROSPECT_PID);
		assert.isTrue(await advanceDay());
		assert.strictEqual((await getScouting())!.used, 1);
		assert.lengthOf((await getPlayer(PROSPECT_PID)).scoutingReports!, 1);

		await advancePhase();
		assert.strictEqual((await getScouting())!.used, 0);
	});

	test("a phase step delivers what is pending", async () => {
		await requestReport(PROSPECT_PID);
		assert.isTrue(await advancePhase());
		assert.lengthOf((await getPlayer(PROSPECT_PID)).scoutingReports!, 1);
	});

	test("a retired player's request is dropped without a report", async () => {
		await requestReport(PROSPECT_PID);
		const p = await getPlayer(PROSPECT_PID);
		await idb.cache.players.put({ ...p, tid: PLAYER.RETIRED });
		await advanceDay();
		assert.isUndefined((await getPlayer(PROSPECT_PID)).scoutingReports);
		assert.lengthOf((await getScouting())!.pending, 0);
	});

	test("a second report on the same player helps less than the first", async () => {
		const sd0 = await meanSdOf(PROSPECT_PID);
		await requestReport(PROSPECT_PID);
		await advanceDay();
		const sd1 = await meanSdOf(PROSPECT_PID);
		await requestReport(PROSPECT_PID);
		await advanceDay();
		const sd2 = await meanSdOf(PROSPECT_PID);
		assert.isBelow(sd1, sd0);
		assert.isBelow(sd2, sd1);
		assert.isBelow(sd1 - sd2, sd0 - sd1);
	});
});

describe("league norms", () => {
	const normsFor = async () => {
		const p = await getPlayer(OWN_PID);
		const row = last(p.ratings);
		const estimate = estimateRatings(p, row, USER_TID, DEFAULT_LEVEL, {
			purpose: "display",
			ovrs: false,
		});
		return (await buildReportInput(p, row.pos, 0, estimate)).norms;
	};

	test("are worked out again for another league, not carried over", async () => {
		const first = await normsFor();
		const players = await idb.cache.players.getAll();
		for (const p of players) {
			const row = last(p.ratings) as unknown as Record<string, number>;
			for (const key of RATINGS) {
				row[key] = 0;
			}
		}
		g.setWithoutSavingToDB("lid", g.get("lid") + 1);
		assert.notDeepEqual(await normsFor(), first);
	});
});

describe("report text", () => {
	test("is part of the delivered report and mentions confidence and potential", async () => {
		await requestReport(PROSPECT_PID);
		await advanceDay();
		const [report] = (await getPlayer(PROSPECT_PID)).scoutingReports!;
		assert.match(report!.text, /confidence/i);
		assert.include(report!.text, "potential");
	});

	test("says how well the scouts agreed", async () => {
		await requestReport(PROSPECT_PID);
		await advanceDay();
		const [report] = (await getPlayer(PROSPECT_PID)).scoutingReports!;
		assert.match(
			report!.text,
			/scouts saw him much the same way|little disagreement|disagreed most|Opinion was split/,
		);
	});

	test("does not change when true ratings change but the estimate does not", async () => {
		const scouted = await getPlayer(PROSPECT_PID);
		const p = {
			...scouted,
			scoutingReports: [
				makeScoutingReport(USER_TID, getReportPrecision(DEFAULT_LEVEL)),
			],
		};
		const row = last(p.ratings);
		const estimate = estimateRatings(p, row, USER_TID, DEFAULT_LEVEL, {
			purpose: "display",
			ovrs: false,
		});
		const textFor = async () =>
			generateReportText(await buildReportInput(p, row.pos, 0, estimate));
		const before = await textFor();

		const shift = 25;
		for (const key of Object.keys(estimate.ratings)) {
			(row as unknown as Record<string, number>)[key] =
				(row as unknown as Record<string, number>)[key]! + shift;
		}
		row.ovr += shift;
		row.pot += shift;
		assert.strictEqual(await textFor(), before);
	});
});

describe("view data", () => {
	const load = async () =>
		(await scoutingReportsView.load({
			inputs: {},
			updateEvents: new Set(["firstRun"]),
			prevInputs: undefined,
			prevOutput: {},
			conditions: {},
		})) as Awaited<ReturnType<typeof getOverview>>;

	test("shows capacity, a pending request and then the delivered report", async () => {
		const empty = await load();
		assert.strictEqual(
			empty.capacity.perWeek,
			getReportsPerWeek(DEFAULT_LEVEL),
		);
		assert.strictEqual(empty.capacity.used, 0);

		await requestReport(PROSPECT_PID);
		const pending = await load();
		assert.strictEqual(pending.capacity.used, 1);
		assert.deepStrictEqual(
			pending.pending.map((p) => p.pid),
			[PROSPECT_PID],
		);
		assert.lengthOf(pending.reports, 0);
		assert.isUndefined(pending.pending[0]!.pot);

		await advanceDay();
		const delivered = await load();
		assert.lengthOf(delivered.pending, 0);
		const [report] = delivered.reports;
		assert.strictEqual(report!.pid, PROSPECT_PID);
		assert.isAbove(report!.text.length, 0);
		assert.isUndefined(report!.before.pot);
		assert.isDefined(report!.after.pot);
		assert.isDefined(report!.pot);
	});

	test("the player summary reflects status before, during and after a report", async () => {
		const p = await getPlayer(PROSPECT_PID);
		const fresh = await getPlayerSummary(p);
		assert.isTrue(fresh.canRequest);
		assert.isFalse(fresh.potVisible);
		assert.strictEqual(fresh.reports, 0);

		await requestReport(PROSPECT_PID);
		const waiting = await getPlayerSummary(p);
		assert.isTrue(waiting.pending);
		assert.isFalse(waiting.canRequest);

		await advanceDay();
		const done = await getPlayerSummary(await getPlayer(PROSPECT_PID));
		assert.isTrue(done.potVisible);
		assert.strictEqual(done.reports, 1);
		assert.isAbove(done.precision, 0);
		assert.isDefined(done.latest);
	});

	test("the own roster is never requestable", async () => {
		const summary = await getPlayerSummary(await getPlayer(OWN_PID));
		assert.isTrue(summary.ownPlayer);
		assert.isFalse(summary.canRequest);
		assert.isTrue(summary.potVisible);
	});
});
