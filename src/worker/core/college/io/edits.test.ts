import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import type {
	Player,
	ScoutingReport,
} from "../../../../common/types/player.ts";
import { last } from "@fne/kernel";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import { resetCache } from "../../../../test/helpers.ts";
import { COLLEGE_STORE_NAMES } from "../../../../common/storeDefs.ts";
import { idb } from "../../../db/idb.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { loadNames } from "../../../util/loadNames.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import {
	commitPending,
	discardPending,
	forEachCollegePlayer,
	getCollegePlayer,
	hasPending,
	readWaitingPlayers,
	stageRecord,
} from "./db.ts";
import { editCollegePlayer, flaggedCollegePlayers } from "./edits.ts";
import { takeDraftClass } from "../runtime/handover.ts";
import { runOffseason } from "../runtime/offseason.ts";
import { createPrograms } from "../ports/programs.ts";
import { withSeededStream, type DraftContext } from "@fne/college";

const LID = 7848;
const TEAMS = 8;
const FIRST = 2020;
const BASE_LAST = 2023;
const SEASON = 2024;
const LEAGUE_SEED = 4713;
const ROOM = 20;
const WATCH_COLOR = 2;
const NO_SUCH_PID = 12;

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
	await Promise.all(
		COLLEGE_STORE_NAMES.map((store) => idb.league.clear(store)),
	);
	const tx = idb.league.transaction(
		["players", ...COLLEGE_STORE_NAMES],
		"readwrite",
	);
	snapshot.players.forEach((p) => void tx.objectStore("players").put(p));
	COLLEGE_STORE_NAMES.forEach((store, i) => {
		snapshot.stores[i]!.forEach(
			(record) => void tx.objectStore(store).put(record as never),
		);
	});
	await tx.done;
};

const players = async () => {
	const rows: Player[] = [];
	await forEachCollegePlayer((batch) => {
		rows.push(...batch);
	});
	return rows;
};

const draft = (): DraftContext => ({
	value: (p) => last(p.ratings).ovr,
	room: ROOM,
	undrafted: 0,
	teams: 4,
});

const report = (text: string) => ({ text }) as ScoutingReport;

let base: Dump;
let pid: number;
let other: number;

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	const teams = withSeededStream(LEAGUE_SEED, (rng) =>
		createPrograms(rng, FIRST, local.playerBioInfo!, PROGRAMS.slice(0, TEAMS)),
	);
	teams.forEach((team) => stageRecord("collegeTeams", team));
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
	await resetCache({});
	[pid, other] = (await players()).map((p) => p.pid) as [number, number];
});

test("a watch flag set on a college player is read back at once and saved with the league", async () => {
	assert.isTrue(await editCollegePlayer(pid, { watch: WATCH_COLOR }));
	assert.strictEqual((await getCollegePlayer(pid))!.watch, WATCH_COLOR);
	assert.isTrue(idb.cache.dirty);

	await commitPending();
	assert.strictEqual(
		(await idb.league.get("players", pid))!.watch,
		WATCH_COLOR,
	);
});

test("a cleared watch flag leaves no key on the row", async () => {
	await editCollegePlayer(pid, { watch: WATCH_COLOR });
	await editCollegePlayer(pid, { watch: 0 });
	await commitPending();
	assert.notProperty(await idb.league.get("players", pid), "watch");
});

test("a note marks the row as noted, and an empty note removes both", async () => {
	await editCollegePlayer(pid, { note: "Arm talent" });
	const noted = (await getCollegePlayer(pid))!;
	assert.strictEqual(noted.note, "Arm talent");
	assert.strictEqual(noted.noteBool, 1);

	await editCollegePlayer(pid, { note: "" });
	await commitPending();
	const stored = await idb.league.get("players", pid);
	assert.notProperty(stored, "note");
	assert.notProperty(stored, "noteBool");
});

test("a report is added after the reports the row had", async () => {
	await editCollegePlayer(pid, { report: report("first") });
	await commitPending();
	await editCollegePlayer(pid, { report: report("second") });
	const texts = (await getCollegePlayer(pid))!.scoutingReports!.map(
		(r) => r.text,
	);
	assert.deepStrictEqual(texts, ["first", "second"]);
});

test("an edit made before an offseason is still on the row after it", async () => {
	const youngest = (a: Player, b: Player) =>
		b.collegeCareer!.intakeSeason - a.collegeCareer!.intakeSeason;
	const stays = (await players()).sort(youngest)[0]!;
	const rows = stays.ratings.length;
	await editCollegePlayer(stays.pid, { watch: WATCH_COLOR, note: "Riser" });
	await runOffseason(SEASON);
	await commitPending();

	const stored = (await idb.league.get("players", stays.pid))!;
	assert.strictEqual(stored.watch, WATCH_COLOR);
	assert.strictEqual(stored.note, "Riser");
	assert.isAbove(stored.ratings.length, rows);
});

test("an edit made before the draft class is taken is on the row that is handed over", async () => {
	await runOffseason(SEASON, { draft: draft() });
	const pool = await takeDraftClassPids();
	await restore(base);
	await editCollegePlayer(pool[0]!, { watch: WATCH_COLOR });
	await runOffseason(SEASON, { draft: draft() });
	const taken = await takeDraftClass(SEASON);

	assert.strictEqual(taken.find((p) => p.pid === pool[0])!.watch, WATCH_COLOR);
});

const takeDraftClassPids = async () =>
	(await takeDraftClass(SEASON)).map((p) => p.pid);

test("a pid that is no college player is refused and nothing is staged", async () => {
	assert.isFalse(await editCollegePlayer(NO_SUCH_PID, { watch: WATCH_COLOR }));
	assert.isFalse(hasPending());
	assert.isFalse(idb.cache.dirty);
});

test("the watched and the noted players are listed, and nobody else", async () => {
	await editCollegePlayer(pid, { watch: WATCH_COLOR });
	await editCollegePlayer(other, { note: "Second look" });
	const flagged = (await flaggedCollegePlayers()).map((p) => p.pid);
	assert.sameMembers(flagged, [pid, other]);
});

test("a noted player who left college and waits for the pro league is still listed", async () => {
	await runOffseason(SEASON, { draft: draft() });
	const waiting = (await readWaitingPlayers())[0]!;
	await editCollegePlayer(waiting.pid, { note: "Late riser" });
	const flagged = (await flaggedCollegePlayers()).map((p) => p.pid);
	assert.include(flagged, waiting.pid);
});

test("no college row enters the pro cache through an edit", async () => {
	await editCollegePlayer(pid, { watch: WATCH_COLOR, note: "x" });
	assert.isUndefined(await idb.cache.players.get(pid));
});
