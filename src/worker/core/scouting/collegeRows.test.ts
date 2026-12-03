import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import { DEFAULT_LEVEL } from "@fne/football";
import { PHASE, PLAYER } from "../../../common/constants.ts";
import type { Player } from "../../../common/types/player.ts";
import { closeFakeLeague, openFakeLeague } from "../../../test/fakeLeague.ts";
import { resetCache } from "../../../test/helpers.ts";
import { setScoutingLevels } from "../../../test/setScoutingLevels.ts";
import { COLLEGE_STORE_NAMES } from "../../../common/storeDefs.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import { loadNames } from "../../util/loadNames.ts";
import { PROGRAMS } from "../../../common/collegePrograms.ts";
import {
	commitPending,
	discardPending,
	forEachCollegePlayer,
	getCollegePlayer,
	stageDelete,
	stageRecord,
} from "../college/io/db.ts";
import { eligibleEarly, leavesNow, withSeededStream } from "@fne/college";
import { runOffseason } from "../college/runtime/offseason.ts";
import { createPrograms } from "../college/ports/programs.ts";
import { readScoutable } from "./collegeRows.ts";
import { deliverNow } from "./deliver.ts";
import { advancePhase } from "./deliver.ts";
import { requestReport } from "./requests.ts";
import { getPlayerSummary } from "./summary.ts";
import { getOverview } from "./summary.ts";
import generate from "../team/generate.ts";

const LID = 7851;
const TEAMS = 8;
const FIRST = 2020;
const BASE_LAST = 2023;
const SEASON = 2024;
const LEAGUE_SEED = 4713;
const USER_TID = 0;
const NOT_ELIGIBLE = "This player is not draft eligible yet.";

type Dump = Awaited<ReturnType<typeof dump>>;

const dump = async () => ({
	players: await idb.league.getAll("players"),
	stores: await Promise.all(
		COLLEGE_STORE_NAMES.map((store) => idb.league.getAll(store)),
	),
});

const restore = async (snapshot: Dump) => {
	discardPending();
	await idb.league.clear("players");
	const tx = idb.league.transaction("players", "readwrite");
	snapshot.players.forEach((p) => void tx.store.put(p));
	await tx.done;
};

const players = async () => {
	const rows: Player[] = [];
	await forEachCollegePlayer((batch) => {
		rows.push(...batch);
	});
	return rows;
};

const getScouting = async () =>
	(await idb.cache.teams.get(USER_TID))!.scouting!;

const width = (range: [number, number]) => range[1] - range[0];

let base: Dump;
let senior: Player;
let junior: Player;
let freshman: Player;

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	const teams = withSeededStream(LEAGUE_SEED, (rng) =>
		createPrograms(rng, FIRST, local.playerBioInfo!, PROGRAMS.slice(0, TEAMS)),
	);
	teams.forEach((t) => stageRecord("collegeTeams", t));
	for (let season = FIRST; season <= BASE_LAST; season++) {
		await runOffseason(season);
	}
	await commitPending();
	base = await dump();
});

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

beforeEach(async () => {
	await restore(base);
	g.setWithoutSavingToDB("lid", LID);
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	g.setWithoutSavingToDB("collegeLeague", true);
	g.setWithoutSavingToDB("userTid", USER_TID);
	await resetCache({ teams: helpers.getTeamsDefault().map(generate) });
	setScoutingLevels({ [USER_TID]: DEFAULT_LEVEL });
	const all = await players();
	senior = all.find((p) => leavesNow(p, SEASON))!;
	junior = all.find((p) => eligibleEarly(p, SEASON))!;
	freshman = all.find((p) => p.collegeCareer!.intakeSeason === SEASON)!;
});

test("the world of the test has a senior, an underclassman who can leave and a freshman", () => {
	assert.isDefined(senior);
	assert.isDefined(junior);
	assert.isDefined(freshman);
});

test("a player in his last college season can be scouted, and the request uses one report of the week", async () => {
	const result = await requestReport(senior.pid);
	assert.deepStrictEqual(result, { success: true });
	const state = await getScouting();
	assert.strictEqual(state.used, 1);
	assert.deepStrictEqual(
		state.pending.map((req) => req.pid),
		[senior.pid],
	);
});

test("an underclassman who can leave early can be scouted", async () => {
	assert.deepStrictEqual(await requestReport(junior.pid), {
		success: true,
	});
});

test("a freshman cannot be scouted yet", async () => {
	const result = await requestReport(freshman.pid);
	assert.deepStrictEqual(result, { success: false, message: NOT_ELIGIBLE });
	assert.strictEqual((await getScouting())?.used ?? 0, 0);
});

test("a delivered report is on the college player, with his range before and after", async () => {
	await requestReport(senior.pid);
	assert.isTrue(await deliverNow());

	const [report, ...more] = (await getCollegePlayer(senior.pid))!
		.scoutingReports!;
	assert.lengthOf(more, 0);
	assert.strictEqual(report!.tid, USER_TID);
	assert.isAtMost(
		width(report!.after.ovrRange),
		width(report!.before.ovrRange),
	);
	assert.isDefined(report!.after.potRange);
	assert.lengthOf((await getScouting()).pending, 0);
	assert.isUndefined(await idb.cache.players.get(senior.pid));
});

test("a second report narrows the range again", async () => {
	await requestReport(senior.pid);
	await deliverNow();
	await requestReport(senior.pid);
	await deliverNow();

	const reports = (await getCollegePlayer(senior.pid))!.scoutingReports!;
	assert.lengthOf(reports, 2);
	assert.deepStrictEqual(reports[1]!.before, reports[0]!.after);
});

test("a request made in college is delivered on the pro row once he is a prospect", async () => {
	await requestReport(senior.pid);
	const row = (await getCollegePlayer(senior.pid))!;
	stageDelete([senior.pid]);
	await idb.cache.players.put({
		...row,
		tid: PLAYER.UNDRAFTED,
		draft: { ...row.draft, year: SEASON },
	});
	assert.isTrue(await deliverNow());
	assert.lengthOf(
		(await idb.cache.players.get(senior.pid))!.scoutingReports!,
		1,
	);
});

test("a request on a player who is gone gives its capacity back and fails nothing", async () => {
	await requestReport(senior.pid);
	stageDelete([senior.pid]);
	assert.isFalse(await deliverNow());
	const state = await getScouting();
	assert.strictEqual(state.used, 0);
	assert.lengthOf(state.pending, 0);
});

test("the page of an eligible player may ask for a report, and the page of a freshman may not", async () => {
	const open = await getPlayerSummary((await readScoutable(senior.pid))!);
	assert.isTrue(open.canRequest);
	assert.isFalse(open.ownPlayer);

	const closed = await getPlayerSummary((await readScoutable(freshman.pid))!);
	assert.isFalse(closed.canRequest);
	assert.strictEqual(closed.blockedReason, NOT_ELIGIBLE);
});

test("the reports page lists a request and a report on college players", async () => {
	await requestReport(senior.pid);
	await deliverNow();
	await requestReport(junior.pid);
	await commitPending();

	const overview = await getOverview();
	assert.deepStrictEqual(
		overview.pending.map((row) => row.pid),
		[junior.pid],
	);
	assert.deepStrictEqual(
		overview.reports.map((row) => [row.pid, row.name]),
		[[senior.pid, `${senior.firstName} ${senior.lastName}`]],
	);
});

test("a phase that passes with the setting off keeps the reports on college players listed once it is back on", async () => {
	await requestReport(senior.pid);
	await deliverNow();
	await commitPending();
	g.setWithoutSavingToDB("collegeLeague", false);
	await advancePhase();
	g.setWithoutSavingToDB("collegeLeague", true);

	const overview = await getOverview();
	assert.deepStrictEqual(
		overview.reports.map((row) => row.pid),
		[senior.pid],
	);
});

test("a college player is read as a prospect of the draft he can first be in", async () => {
	assert.strictEqual((await readScoutable(senior.pid))!.draft.year, SEASON);
	assert.strictEqual((await readScoutable(junior.pid))!.draft.year, SEASON);
	assert.isAbove((await readScoutable(freshman.pid))!.draft.year, SEASON);
});

test("with the setting off a college player is not found", async () => {
	g.setWithoutSavingToDB("collegeLeague", false);
	assert.deepStrictEqual(await requestReport(senior.pid), {
		success: false,
		message: "Player not found.",
	});
});
