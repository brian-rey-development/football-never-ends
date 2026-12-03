import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import { DEFAULT_LEVEL } from "@fne/football";
import { PHASE, PLAYER } from "../../common/constants.ts";
import type { Player } from "../../common/types/player.ts";
import { closeFakeLeague, openFakeLeague } from "../../test/fakeLeague.ts";
import { resetCache } from "../../test/helpers.ts";
import { setScoutingLevels } from "../../test/setScoutingLevels.ts";
import { PROGRAMS } from "../../common/collegePrograms.ts";
import {
	commitPending,
	discardPending,
	forEachCollegePlayer,
	getCollegePlayer,
	hasPending,
	nextCollegePid,
	primePids,
	stageDelete,
	stagePatch,
} from "../core/college/io/db.ts";
import { eligibleEarly, leavesNow } from "@fne/college";
import { editCollegePlayer } from "../core/college/io/edits.ts";
import { seasonFacts, type SeasonFacts } from "../core/college/io/facts.ts";
import { revealThrough } from "../core/college/runtime/reveal.ts";
import { buildWorld } from "../core/college/runtime/world.ts";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import helpers from "../util/helpers.ts";
import local from "../util/local.ts";
import { loadNames } from "../util/loadNames.ts";
import collegePlayer, { type CollegePlayerPage } from "./collegePlayer.ts";
import playerView from "./player.ts";
import generate from "../core/team/generate.ts";

const LID = 7852;
const SEASON = 2027;
const LEAGUE_SEED = 431;
const SEEDS = PROGRAMS.slice(0, 8);
const WEEKS = 5;
const USER_TID = 0;
const TIMEOUT = 300_000;
const NO_SUCH_PID = 17;
const BEYOND_ISSUED = 10;
const NO_PROGRAM_CTID = 9_999;
const NOT_LEFT = "He has left college football and is not in the pro league.";
const NOT_FOUND = { errorMessage: "Player not found." };
// Anything that says how good he is
const RATING_KEYS = [
	"ovr",
	"pot",
	"ovrRange",
	"potRange",
	"ovrs",
	"pots",
	"ratings",
	"ratingGroups",
	"otherRatings",
	"market",
	"skills",
	"development",
	"value",
];

let facts: SeasonFacts;
let senior: Player;
let junior: Player;
let freshman: Player;

const players = async () => {
	const rows: Player[] = [];
	await forEachCollegePlayer((batch) => {
		rows.push(...batch);
	});
	return rows;
};

const FIRST_RUN = new Set(["firstRun"]);

const load = async (pid: number | undefined) => {
	const args = {
		inputs: { pid },
		updateEvents: FIRST_RUN,
	} as unknown as Parameters<typeof collegePlayer.load>[0];
	return (await collegePlayer.load(args))!;
};

const pageOf = async (pid: number) => {
	const data = await load(pid);
	assert.property(data, "page");
	return (data as { page: CollegePlayerPage }).page;
};

const keysIn = (value: unknown): string[] => {
	if (value === null || typeof value !== "object") {
		return [];
	}
	return Object.entries(value).flatMap(([key, inner]) => [
		key,
		...keysIn(inner),
	]);
};

const gamesOf = (ctid: number) =>
	facts.games.filter((game) => game.home === ctid || game.away === ctid);

const played = (p: Player) => facts.players.get(p.pid)?.stats.gp ?? 0;

beforeAll(async () => {
	await openFakeLeague(LID);
	await resetCache({});
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	g.setWithoutSavingToDB("collegeLeague", true);
	await buildWorld(SEASON, SEEDS);
	await commitPending();
	await revealThrough(SEASON, WEEKS);
	await commitPending();
	facts = (await seasonFacts(SEASON))!;
	const all = (await players()).sort((a, b) => played(b) - played(a));
	senior = all.find((p) => leavesNow(p, SEASON))!;
	junior = all.find((p) => eligibleEarly(p, SEASON))!;
	freshman = all.find((p) => p.collegeCareer!.intakeSeason === SEASON)!;
}, TIMEOUT);

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

beforeEach(async () => {
	g.setWithoutSavingToDB("lid", LID);
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("phase", PHASE.REGULAR_SEASON);
	g.setWithoutSavingToDB("collegeLeague", true);
	g.setWithoutSavingToDB("userTid", USER_TID);
	await resetCache({ teams: helpers.getTeamsDefault().map(generate) });
	setScoutingLevels({ [USER_TID]: DEFAULT_LEVEL });
});

test("the page of a player in his last season says who he is and where he plays", async () => {
	const page = await pageOf(senior.pid);
	const program = SEEDS[senior.collegeCareer!.ctid]!;
	assert.strictEqual(page.pid, senior.pid);
	assert.strictEqual(page.name, `${senior.firstName} ${senior.lastName}`);
	assert.strictEqual(page.program.abbrev, program.abbrev);
	assert.strictEqual(page.stars, senior.collegeCareer!.stars);
	assert.strictEqual(page.age, SEASON - senior.born.year);
	assert.match(page.classLabel, /Senior$/);
	assert.deepStrictEqual(page.face, senior.face);
});

test("a player in his last season is a prospect of this draft, with a range and a report to ask for", async () => {
	const page = await pageOf(senior.pid);
	assert.isTrue(page.eligible);
	assert.strictEqual(page.standing, "final");
	assert.strictEqual(page.draftYear, SEASON);
	assert.isBelow(page.profile!.ovr.lo, page.profile!.ovr.hi);
	assert.isNotEmpty(page.profile!.ratingGroups);
	assert.isTrue(page.scoutingReport!.canRequest);
	assert.isAbove(page.boardRank!, 0);
});

test("an underclassman who can leave early has a public outlook", async () => {
	const page = await pageOf(junior.pid);
	assert.isTrue(page.eligible);
	assert.include(["declare", "undecided", "return"], page.standing);
	assert.isDefined(page.profile);
});

test("nothing on a freshman's page says how good he is", async () => {
	const page = await pageOf(freshman.pid);
	assert.isFalse(page.eligible);
	assert.strictEqual(page.standing, "notEligible");
	assert.isAbove(page.draftYear, SEASON);
	assert.isUndefined(page.profile);
	assert.isUndefined(page.scoutingReport);
	assert.isUndefined(page.boardRank);
	assert.notIncludeMembers(keysIn(page), RATING_KEYS);
});

test("the season in play is the last row of his college seasons, with the games counted so far", async () => {
	const page = await pageOf(senior.pid);
	const row = page.seasons.at(-1)!;
	assert.strictEqual(row.season, SEASON);
	assert.strictEqual(row.gp, played(senior));
	assert.isAbove(row.gp, 0);
	assert.deepStrictEqual(
		page.seasons.map((r) => r.season),
		page.seasons.map((r) => r.season).sort((a, b) => a - b),
	);
});

test("the game log has a row for every game his program has played, and says when he did not play", async () => {
	const page = await pageOf(senior.pid);
	const games = gamesOf(senior.collegeCareer!.ctid);
	assert.deepStrictEqual(
		page.games.map((row) => row.week),
		games.map((game) => game.week),
	);
	assert.lengthOf(
		page.games.filter((row) => row.line !== undefined),
		played(senior),
	);
	const ctid = senior.collegeCareer!.ctid;
	assert.deepStrictEqual(
		page.games.map((row) => [row.pts, row.oppPts, row.won]),
		games.map((game) => {
			const [own, other] =
				game.home === ctid
					? [game.homePts, game.awayPts]
					: [game.awayPts, game.homePts];
			return [own, other, own > other];
		}),
	);

	const benched = await pageOf(freshman.pid);
	assert.lengthOf(
		benched.games.filter((row) => row.line !== undefined),
		played(freshman),
	);
});

test("the page carries his season's advanced performance among the players of his position", async () => {
	const page = await pageOf(senior.pid);
	const performance = page.performance!;
	assert.strictEqual(performance.season, page.gameSeason);
	assert.strictEqual(performance.team, page.program.abbrev);
	assert.strictEqual(performance.gp, played(senior));
	assert.isTrue(performance.qualified);
	assert.isAbove(performance.poolSize, 1);
	assert.isNotEmpty(performance.groups);
	assert.isUndefined(performance.market);
});

test("the performance of a scatter lead names the players around him", async () => {
	const page = await pageOf(senior.pid);
	const lead = page.performance!.lead;
	if (lead?.kind !== "scatter") {
		return;
	}
	const subject = lead.points.filter((point) => point.subject);
	assert.lengthOf(subject, 1);
	assert.strictEqual(subject[0]!.name, page.name);
	assert.isTrue(lead.points.every((point) => point.name !== ""));
	assert.lengthOf(
		new Set(lead.points.map((point) => point.pid)),
		lead.points.length,
	);
});

test("the weeks of his performance are the games he played, from the same lines as his game log", async () => {
	const page = await pageOf(senior.pid);
	const weeks = page.games.filter((row) => row.line).map((row) => row.week);
	assert.deepStrictEqual(
		page.performance!.games!.rows.map((row) => row.week),
		weeks,
	);
});

test("a player who did not play still has the performance of the season, with no games", async () => {
	const page = await pageOf(freshman.pid);
	assert.strictEqual(page.performance!.gp, played(freshman));
	assert.strictEqual(
		page.performance!.games === undefined,
		played(freshman) === 0,
	);
});

test("the performance of the season just finished is shown between the postseason and the preseason", async () => {
	g.setWithoutSavingToDB("phase", PHASE.DRAFT);
	const page = await pageOf(senior.pid);
	assert.strictEqual(page.performance!.season, SEASON);
});

test("a pid that is no player is not found", async () => {
	assert.deepStrictEqual(await load(NO_SUCH_PID), NOT_FOUND);
	assert.deepStrictEqual(await load(undefined), NOT_FOUND);
});

const spare = async () => {
	const used = new Set([senior.pid, junior.pid, freshman.pid]);
	return (await players()).find((p) => !used.has(p.pid))!;
};

test("the pid of a college player whose row is gone says that he left football", async () => {
	const gone = await spare();
	stageDelete([gone.pid]);
	await commitPending();
	assert.deepStrictEqual(await load(gone.pid), { errorMessage: NOT_LEFT });
});

test("a pid no college player was ever given is not found", async () => {
	await primePids();
	assert.deepStrictEqual(
		await load(nextCollegePid() + BEYOND_ISSUED),
		NOT_FOUND,
	);
});

test("a player whose program is missing is not said to have left football", async () => {
	const orphan = await spare();
	stagePatch(orphan.pid, {
		set: { collegeCareer: { ...orphan.collegeCareer!, ctid: NO_PROGRAM_CTID } },
	});
	await commitPending();
	assert.deepStrictEqual(await load(orphan.pid), NOT_FOUND);
});

test("between the college postseason and the next preseason the game log is the season just finished, named by its year", async () => {
	g.setWithoutSavingToDB("phase", PHASE.DRAFT);
	const page = await pageOf(senior.pid);
	assert.strictEqual(page.season, SEASON + 1);
	assert.strictEqual(page.gameSeason, SEASON);
	assert.deepStrictEqual(
		page.games.map((row) => row.week),
		gamesOf(senior.collegeCareer!.ctid).map((game) => game.week),
	);
});

test("during a season the game log is that season's", async () => {
	assert.strictEqual((await pageOf(senior.pid)).gameSeason, SEASON);
});

test("a player who is in the pro league by now is sent to his pro page", async () => {
	const row = (await getCollegePlayer(senior.pid))!;
	await idb.cache.players.put({ ...row, tid: PLAYER.UNDRAFTED });
	assert.deepStrictEqual(await load(senior.pid), {
		redirectUrl: helpers.leagueUrl(["player", senior.pid]),
	});
});

test("the pro page of a pid that is a college player sends the user to his college page", async () => {
	const args = {
		inputs: { pid: senior.pid },
		updateEvents: FIRST_RUN,
		prevOutput: {},
	} as unknown as Parameters<typeof playerView.load>[0];
	assert.deepStrictEqual(await playerView.load(args), {
		redirectUrl: helpers.leagueUrl(["college_player", senior.pid]),
	});
});

test("with the setting off a college player is not found on either page", async () => {
	g.setWithoutSavingToDB("collegeLeague", false);
	assert.deepStrictEqual(await load(senior.pid), NOT_FOUND);
	const args = {
		inputs: { pid: senior.pid },
		updateEvents: FIRST_RUN,
		prevOutput: {},
	} as unknown as Parameters<typeof playerView.load>[0];
	assert.deepStrictEqual(await playerView.load(args), NOT_FOUND);
});

test("the page carries the note the user wrote on him", async () => {
	assert.isUndefined((await pageOf(freshman.pid)).note);
	await editCollegePlayer(freshman.pid, { note: "Second look" });
	assert.strictEqual((await pageOf(freshman.pid)).note, "Second look");
	await editCollegePlayer(freshman.pid, { note: "" });
	await commitPending();
});

test("a saved note loads the page again", async () => {
	const args = {
		inputs: { pid: senior.pid },
		prevInputs: { pid: senior.pid },
		updateEvents: new Set(["notes"]),
	} as unknown as Parameters<typeof collegePlayer.load>[0];
	assert.property(await collegePlayer.load(args), "page");
});

test("opening a page writes nothing", async () => {
	await pageOf(senior.pid);
	await pageOf(freshman.pid);
	assert.lengthOf(await idb.cache.players.getAll(), 0);
	assert.isFalse(hasPending());
});
