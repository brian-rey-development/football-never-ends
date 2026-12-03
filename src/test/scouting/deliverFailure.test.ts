import { assert, beforeEach, describe, test, vi } from "vitest";
import { setScoutingLevels } from "../setScoutingLevels.ts";
import { DEFAULT_LEVEL } from "@fne/football";
import { DAYS_PER_WEEK } from "../../common/scoutingReports.ts";
import { PHASE, PLAYER } from "../../common/constants.ts";
import type { Player } from "../../common/types/player.ts";
import { mockIDBLeague, resetCache, resetG } from "../helpers.ts";
import { idb } from "../../worker/db/idb.ts";
import g from "../../worker/util/g.ts";
import helpers from "../../worker/util/helpers.ts";
import local from "../../worker/util/local.ts";
import develop from "../../worker/core/player/develop.ts";
import playerGenerate from "../../worker/core/player/generate.ts";
import { advanceDay } from "../../worker/core/scouting/deliver.ts";
import { deliverNow } from "../../worker/core/scouting/deliver.ts";
import { advancePhase } from "../../worker/core/scouting/deliver.ts";
import { requestReport } from "../../worker/core/scouting/requests.ts";
import teamGenerate from "../../worker/core/team/generate.ts";

const USER_TID = 0;
const FIRST_PID = 100;
const BAD_PID = 101;
const LAST_PID = 102;
const PROSPECT_PIDS = [FIRST_PID, BAD_PID, LAST_PID];

const makeProspect = (pid: number) => {
	const p = playerGenerate(PLAYER.UNDRAFTED, 21, g.get("season"), false);
	develop(p, 0);
	return { ...p, pid };
};

// A player without ratings can't be estimated, so a report on him can't be built
const withoutRatings = (p: Player): Player => ({
	...p,
	ratings: [] as unknown as Player["ratings"],
});

const getReports = async (pid: number) =>
	((await idb.cache.players.get(pid)) as Player).scoutingReports ?? [];

const requestAll = async () => {
	for (const pid of PROSPECT_PIDS) {
		await requestReport(pid);
	}
};

beforeEach(async () => {
	vi.restoreAllMocks();
	resetG();
	g.setWithoutSavingToDB("lid", 1);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	local.scoutingNorms = { key: "", byPos: {} };
	await resetCache({
		players: await Promise.all(PROSPECT_PIDS.map(makeProspect)),
		teams: helpers.getTeamsDefault().map(teamGenerate),
	});
	idb.league = mockIDBLeague();
	setScoutingLevels({ [USER_TID]: DEFAULT_LEVEL });
});

const getScouting = async () => (await idb.cache.teams.get(USER_TID))!.scouting;

const breakPlayer = async (pid: number) => {
	const p = (await idb.cache.players.get(pid))!;
	await idb.cache.players.put(withoutRatings(p));
	return vi.spyOn(console, "error").mockImplementation(() => {});
};

describe("a report that can't be built", () => {
	test("is logged and dropped, and the rest are delivered once", async () => {
		await requestAll();
		const logged = await breakPlayer(BAD_PID);
		await advanceDay();
		assert.lengthOf(await getReports(FIRST_PID), 1);
		assert.lengthOf(await getReports(BAD_PID), 0);
		assert.lengthOf(await getReports(LAST_PID), 1);
		const reportFailures = logged.mock.calls.filter(([message]) =>
			String(message).startsWith("Scouting report on player"),
		);
		assert.lengthOf(reportFailures, 1);
		assert.lengthOf((await getScouting())!.pending, 0);
	});

	test("does not stall the next day or deliver anything twice", async () => {
		await requestAll();
		await breakPlayer(BAD_PID);
		await advanceDay();
		assert.isFalse(await advanceDay());
		for (const pid of [FIRST_PID, LAST_PID]) {
			assert.lengthOf(await getReports(pid), 1);
		}
	});

	test("does not deliver the requests before it again when it is the last one", async () => {
		await requestAll();
		await breakPlayer(LAST_PID);
		await advanceDay();
		await advanceDay();
		assert.lengthOf(await getReports(FIRST_PID), 1);
		assert.lengthOf(await getReports(BAD_PID), 1);
		assert.lengthOf(await getReports(LAST_PID), 0);
	});

	test("gives its capacity back and tells the user", async () => {
		await requestAll();
		await breakPlayer(BAD_PID);
		await deliverNow();
		assert.strictEqual((await getScouting())!.used, PROSPECT_PIDS.length - 1);
		const events = await idb.cache.events.getAll();
		assert.isTrue(
			events.some(
				(e) =>
					e.type === "scoutingReport" &&
					e.text?.includes("could not be completed") &&
					e.pids?.[0] === BAD_PID,
			),
		);
	});

	test("keeps the capacity charge when it was asked for in an earlier week", async () => {
		await requestAll();
		await breakPlayer(BAD_PID);
		const t = (await idb.cache.teams.get(USER_TID))!;
		await idb.cache.teams.put({
			...t,
			scouting: { ...t.scouting!, week: t.scouting!.week + 1 },
		});
		await deliverNow();
		assert.strictEqual((await getScouting())!.used, PROSPECT_PIDS.length);
	});

	test("counts as not delivered when it was the only request", async () => {
		await requestReport(BAD_PID);
		await breakPlayer(BAD_PID);
		assert.isFalse(await deliverNow());
	});
});

describe("a player who is gone when his report is due", () => {
	test("gives the capacity back, writes nothing and says so", async () => {
		await requestAll();
		const p = (await idb.cache.players.get(BAD_PID))!;
		await idb.cache.players.put({ ...p, tid: PLAYER.RETIRED });
		assert.isTrue(await deliverNow());
		assert.lengthOf(await getReports(BAD_PID), 0);
		assert.strictEqual((await getScouting())!.used, PROSPECT_PIDS.length - 1);
		const events = await idb.cache.events.getAll();
		assert.isTrue(
			events.some((e) => e.text?.includes("could not be completed")),
		);
	});
});

describe("AI teams that can't pick their reports", () => {
	const ROSTERED_PID = 200;
	const AI_TID = 5;

	const breakRosteredPlayer = async () => {
		const p = makeProspect(ROSTERED_PID);
		await idb.cache.players.put(withoutRatings({ ...p, tid: AI_TID }));
		return vi.spyOn(console, "error").mockImplementation(() => {});
	};

	test("do not stop the day, and the user's report is still delivered", async () => {
		await requestReport(FIRST_PID);
		const logged = await breakRosteredPlayer();
		let delivered = false;
		for (let day = 0; day < DAYS_PER_WEEK; day++) {
			delivered = (await advanceDay()) || delivered;
		}
		assert.isTrue(delivered);
		assert.lengthOf(await getReports(FIRST_PID), 1);
		assert.isAbove(logged.mock.calls.length, 0);
	});

	test("do not stop the phase from advancing, and the user's report is still delivered", async () => {
		await requestReport(FIRST_PID);
		const logged = await breakRosteredPlayer();
		assert.isTrue(await advancePhase());
		assert.lengthOf(await getReports(FIRST_PID), 1);
		assert.isAbove(logged.mock.calls.length, 0);
	});
});

describe("saving after every request", () => {
	const failSaveAfter = (delivered: number) => {
		const put = idb.cache.teams.put.bind(idb.cache.teams);
		return vi.spyOn(idb.cache.teams, "put").mockImplementation((t) => {
			const left = t.scouting?.pending.length;
			if (left === PROSPECT_PIDS.length - delivered) {
				return Promise.reject(new Error("disk full"));
			}
			return put(t);
		});
	};

	test("keeps what was saved before a save that fails, so those requests are not delivered twice", async () => {
		await requestAll();
		const spy = failSaveAfter(2);
		await advanceDay().then(
			() => assert.fail("the failed save should reach the caller"),
			(error: Error) => assert.strictEqual(error.message, "disk full"),
		);
		spy.mockRestore();
		assert.deepStrictEqual(
			(await getScouting())!.pending.map((req) => req.pid),
			[BAD_PID, LAST_PID],
		);
		await advanceDay();
		for (const pid of [FIRST_PID, LAST_PID]) {
			assert.lengthOf(await getReports(pid), 1);
		}
	});

	test("delivers again only the one request whose save failed", async () => {
		await requestAll();
		const spy = failSaveAfter(2);
		await advanceDay().catch(() => {});
		spy.mockRestore();
		assert.lengthOf(await getReports(BAD_PID), 1);
		await advanceDay();
		assert.lengthOf(await getReports(FIRST_PID), 1);
		assert.lengthOf(await getReports(BAD_PID), 2);
		assert.lengthOf(await getReports(LAST_PID), 1);
	});
});

describe("a notification that fails", () => {
	test("does not undo the report, refund the capacity or drop the request", async () => {
		await requestReport(FIRST_PID);
		const add = idb.cache.events.add.bind(idb.cache.events);
		vi.spyOn(idb.cache.events, "add").mockImplementation((event) =>
			event.text?.includes("is ready")
				? Promise.reject(new Error("no room for an event"))
				: add(event),
		);
		const logged = vi.spyOn(console, "error").mockImplementation(() => {});
		assert.isTrue(await deliverNow());
		assert.lengthOf(await getReports(FIRST_PID), 1);
		assert.strictEqual((await getScouting())!.used, 1);
		assert.lengthOf((await getScouting())!.pending, 0);
		assert.lengthOf(logged.mock.calls, 1);
		const events = await idb.cache.events.getAll();
		assert.isFalse(
			events.some((e) => e.text?.includes("could not be completed")),
		);
	});
});

describe("the notice of a request that is dropped", () => {
	test("escapes the name of the player", async () => {
		await requestReport(BAD_PID);
		const p = (await idb.cache.players.get(BAD_PID))!;
		await idb.cache.players.put({
			...withoutRatings(p),
			firstName: "<b>Bad</b>",
			lastName: `"O'Neil" & Co`,
		});
		vi.spyOn(console, "error").mockImplementation(() => {});
		await deliverNow();
		const events = await idb.cache.events.getAll();
		const text = events.find((e) =>
			e.text?.includes("could not be completed"),
		)?.text;
		assert.include(
			text,
			"&lt;b&gt;Bad&lt;/b&gt; &quot;O&#39;Neil&quot; &amp; Co",
		);
		assert.notInclude(text, "<b>");
	});
});

describe("a player who changes while his report is built", () => {
	test("keeps the change, because the report is written onto the current player", async () => {
		await requestReport(FIRST_PID);
		const original = idb.cache.players.indexGetAll.bind(idb.cache.players);
		vi.spyOn(idb.cache.players, "indexGetAll").mockImplementation(
			async (...args) => {
				const current = (await idb.cache.players.get(FIRST_PID))!;
				await idb.cache.players.put({ ...current, firstName: "Changed" });
				return original(...args);
			},
		);
		await advanceDay();
		const p = (await idb.cache.players.get(FIRST_PID))!;
		assert.strictEqual(p.firstName, "Changed");
		assert.lengthOf(p.scoutingReports!, 1);
	});
});
