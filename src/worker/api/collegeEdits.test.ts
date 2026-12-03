import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import { PLAYER } from "../../common/constants.ts";
import type { Player } from "../../common/types/player.ts";
import { closeFakeLeague, openFakeLeague } from "../../test/fakeLeague.ts";
import { resetCache } from "../../test/helpers.ts";
import { PROGRAMS } from "../../common/collegePrograms.ts";
import {
	commitPending,
	discardPending,
	forEachCollegePlayer,
	getCollegePlayer,
	stageRecord,
} from "../core/college/io/db.ts";
import { runOffseason } from "../core/college/runtime/offseason.ts";
import { createPrograms } from "../core/college/ports/programs.ts";
import { withSeededStream } from "@fne/college";
import { idb } from "../db/idb.ts";
import g from "../util/g.ts";
import local from "../util/local.ts";
import { loadNames } from "../util/loadNames.ts";
import api from "./index.ts";
import generate from "../core/player/generate.ts";

const LID = 7849;
const TEAMS = 4;
const SEASON = 2026;
const LEAGUE_SEED = 5179;
const WATCH_COLOR = 1;
const DRAFT_YEAR = 2026;

let collegePid: number;
let otherCollegePid: number;
let proPid: number;

const collegePlayers = async () => {
	const rows: Player[] = [];
	await forEachCollegePlayer((batch) => {
		rows.push(...batch);
	});
	return rows;
};

const clearEdits = async () => {
	discardPending();
	for (const p of await idb.league.getAll("players")) {
		delete p.watch;
		delete p.note;
		delete p.noteBool;
		await idb.league.put("players", p);
	}
};

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	g.setWithoutSavingToDB("season", SEASON);
	const teams = withSeededStream(LEAGUE_SEED, (rng) =>
		createPrograms(rng, SEASON, local.playerBioInfo!, PROGRAMS.slice(0, TEAMS)),
	);
	teams.forEach((team) => stageRecord("collegeTeams", team));
	await runOffseason(SEASON);
	await commitPending();
});

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

beforeEach(async () => {
	await clearEdits();
	g.setWithoutSavingToDB("collegeLeague", true);
	const pro = generate(PLAYER.UNDRAFTED, 20, DRAFT_YEAR, false);
	await resetCache({ players: [pro] });
	proPid = (await idb.cache.players.getAll())[0]!.pid;
	[collegePid, otherCollegePid] = (await collegePlayers()).map(
		(p) => p.pid,
	) as [number, number];
});

test("a college player is watched and the flag is read back", async () => {
	await api.main.updatePlayerWatch({ pid: collegePid, watch: WATCH_COLOR });
	assert.strictEqual(await api.main.getPlayerWatch(collegePid), WATCH_COLOR);

	await api.main.updatePlayerWatch({ pid: collegePid, watch: 0 });
	assert.strictEqual(await api.main.getPlayerWatch(collegePid), 0);
});

test("a watch color the league does not have clears the flag, as on a pro player", async () => {
	await api.main.updatePlayerWatch({ pid: collegePid, watch: WATCH_COLOR });
	await api.main.updatePlayerWatch({
		pid: collegePid,
		watch: g.get("numWatchColors") + 1,
	});
	assert.strictEqual(await api.main.getPlayerWatch(collegePid), 0);
});

test("pro and college players are flagged together", async () => {
	await api.main.updatePlayersWatch({
		pids: [proPid, collegePid, otherCollegePid],
		watch: WATCH_COLOR,
	});
	assert.strictEqual((await idb.cache.players.get(proPid))!.watch, WATCH_COLOR);
	assert.strictEqual((await getCollegePlayer(collegePid))!.watch, WATCH_COLOR);
	assert.strictEqual(
		(await getCollegePlayer(otherCollegePid))!.watch,
		WATCH_COLOR,
	);
});

test("a group with one watched player is watched as a whole when no color is given", async () => {
	await api.main.updatePlayerWatch({ pid: collegePid, watch: WATCH_COLOR });
	await api.main.updatePlayersWatch({ pids: [proPid, collegePid] });
	assert.strictEqual((await idb.cache.players.get(proPid))!.watch, WATCH_COLOR);
	assert.strictEqual((await getCollegePlayer(collegePid))!.watch, WATCH_COLOR);
});

test("a note on a college player is stored and cleared", async () => {
	const info = { type: "player", pid: collegePid } as const;
	await api.main.setNote({ ...info, editedNote: "Watch his hands" });
	assert.strictEqual(
		(await getCollegePlayer(collegePid))!.note,
		"Watch his hands",
	);

	await api.main.setNote({ ...info, editedNote: "" });
	assert.notProperty(await getCollegePlayer(collegePid), "note");
});

test("clearing the watch list clears college players, and the undo brings them back", async () => {
	await api.main.updatePlayerWatch({ pid: collegePid, watch: WATCH_COLOR });
	const undoKey = await api.main.clearWatchList("all");
	assert.notProperty(await getCollegePlayer(collegePid), "watch");

	await local.undoLog.undo(undoKey);
	assert.strictEqual((await getCollegePlayer(collegePid))!.watch, WATCH_COLOR);
});

test("clearing the notes clears college players, and the undo brings them back", async () => {
	const info = { type: "player", pid: collegePid } as const;
	await api.main.setNote({ ...info, editedNote: "Riser" });
	const undoKey = await api.main.clearNotes("player");
	assert.notProperty(await getCollegePlayer(collegePid), "note");

	await local.undoLog.undo(undoKey);
	assert.strictEqual((await getCollegePlayer(collegePid))!.note, "Riser");
});

test("with the setting off a college player cannot be edited", async () => {
	g.setWithoutSavingToDB("collegeLeague", false);
	await api.main.updatePlayerWatch({ pid: collegePid, watch: WATCH_COLOR });
	assert.notProperty(await getCollegePlayer(collegePid), "watch");

	let message = "";
	try {
		await api.main.setNote({
			type: "player",
			pid: collegePid,
			editedNote: "x",
		});
	} catch (error) {
		message = (error as Error).message;
	}
	assert.strictEqual(message, "Invalid object");
});

test("no college row enters the pro cache through the API", async () => {
	await api.main.updatePlayerWatch({ pid: collegePid, watch: WATCH_COLOR });
	await api.main.updatePlayersWatch({ pids: [collegePid, otherCollegePid] });
	await api.main.setNote({
		type: "player",
		pid: collegePid,
		editedNote: "x",
	});
	await api.main.clearWatchList("all");
	await api.main.clearNotes("player");
	const cached = await idb.cache.players.getAll();
	assert.deepStrictEqual(
		cached.map((p) => p.pid),
		[proPid],
	);
});
