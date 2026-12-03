import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import type { Player } from "../../../../common/types/player.ts";
import { last } from "@fne/kernel";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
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
	readRecord,
	readWaitingPlayers,
	stageRecord,
} from "../io/db.ts";
import { takeDraftClass, takeUndrafted } from "./handover.ts";
import { runOffseason, runOffseasonUntil } from "./offseason.ts";
import { ROSTER_SIZE, withSeededStream, type DraftContext } from "@fne/college";
import { createPrograms } from "../ports/programs.ts";
const LID = 7833;
const TEAMS = 8;
const FIRST = 2020;
const BASE_LAST = 2023;
const SEASON = 2024;
const LEAGUE_SEED = 4712;
const ROOM = 20;
const UNDRAFTED = 6;
const PRO_TEAMS = 4;
const DEPART_ONLY = 1;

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

const draft = (room = ROOM, undrafted = UNDRAFTED): DraftContext => ({
	value: (p) => last(p.ratings).ovr,
	room,
	undrafted,
	teams: PRO_TEAMS,
});

const players = async () => {
	const rows: Player[] = [];
	await forEachCollegePlayer((batch) => {
		rows.push(...batch);
	});
	return rows;
};

const waitingAs = async (kind: "pool" | "undrafted") =>
	(await readWaitingPlayers()).filter(
		(p) => p.collegeCareer!.left!.as === kind,
	);

const pidsOf = (rows: Player[]) => rows.map((p) => p.pid).sort((a, b) => a - b);

let base: Dump;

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

beforeEach(() => restore(base));

test("the offseason marks the pool and the undrafted class of the season", async () => {
	await runOffseason(SEASON, { draft: draft() });
	const waiting = await readWaitingPlayers();

	assert.lengthOf(await waitingAs("pool"), ROOM);
	assert.lengthOf(await waitingAs("undrafted"), UNDRAFTED);
	assert.isTrue(waiting.every((p) => p.collegeCareer!.left!.season === SEASON));
});

test("at each position the pool holds the most valued leavers, and the undrafted class the next", async () => {
	await runOffseason(SEASON, { draft: draft() });
	const [pool, undrafted] = [
		await waitingAs("pool"),
		await waitingAs("undrafted"),
	];
	const at = (rows: Player[], pos: string) =>
		rows.filter((p) => p.pos === pos).map((p) => last(p.ratings).ovr);

	for (const pos of new Set(undrafted.map((p) => p.pos!))) {
		assert.isAtLeast(
			Math.min(...at(pool, pos), Infinity),
			Math.max(...at(undrafted, pos)),
			pos,
		);
	}
	assert.isAbove(new Set(pool.map((p) => p.pos)).size, 5);
});

test("a player who waits is out of the college world", async () => {
	await runOffseason(SEASON, { draft: draft() });
	const waiting = await readWaitingPlayers();
	const active = new Set(pidsOf(await players()));
	const roster = (await readRecord("collegeRosters", SEASON + 1))!;
	const listed = new Set(roster.pid);

	assert.lengthOf(await players(), TEAMS * ROSTER_SIZE);
	assert.isFalse(waiting.some((p) => active.has(p.pid)));
	assert.isFalse(waiting.some((p) => listed.has(p.pid)));
	assert.isTrue(waiting.every((p) => last(p.ratings).season === SEASON));
});

test("the names of those who wait are kept with those who left", async () => {
	await runOffseason(SEASON, { draft: draft() });
	const doc = (await readRecord("collegeSeasons", SEASON))!;
	for (const p of await readWaitingPlayers()) {
		assert.strictEqual(doc.departed![p.pid], `${p.firstName} ${p.lastName}`);
	}
});

test("the draft class is handed over once, with its college record", async () => {
	await runOffseason(SEASON, { draft: draft() });
	const pool = pidsOf(await waitingAs("pool"));
	const taken = await takeDraftClass(SEASON);

	assert.deepStrictEqual(pidsOf(taken), pool);
	assert.isTrue(
		taken.every((p) => p.collegeCareer!.intakeSeason <= SEASON - 2),
	);
	assert.lengthOf(await takeDraftClass(SEASON), 0);
	assert.lengthOf(await waitingAs("pool"), 0);
	assert.lengthOf(await waitingAs("undrafted"), UNDRAFTED);
});

test("what is handed over is a copy the league worker may change", async () => {
	await runOffseason(SEASON, { draft: draft() });
	const [before] = await waitingAs("pool");
	const [taken] = (await takeDraftClass(SEASON)).filter(
		(p) => p.pid === before!.pid,
	);

	assert.notStrictEqual(taken, before);
	assert.deepStrictEqual(taken, before);
});

test("the undrafted class is handed over on its own", async () => {
	await runOffseason(SEASON, { draft: draft() });
	await takeDraftClass(SEASON);
	const taken = await takeUndrafted(SEASON);

	assert.lengthOf(taken, UNDRAFTED);
	assert.lengthOf(await readWaitingPlayers(), 0);
	assert.lengthOf(await takeUndrafted(SEASON), 0);
});

test("a class of another season is not handed over", async () => {
	await runOffseason(SEASON, { draft: draft() });

	assert.lengthOf(await takeDraftClass(SEASON + 1), 0);
	assert.lengthOf(await waitingAs("pool"), ROOM);
});

test("a hand-over is saved with the rest, and the rows are gone from the database", async () => {
	await runOffseason(SEASON, { draft: draft() });
	const taken = await takeDraftClass(SEASON);
	await commitPending();

	for (const p of taken) {
		assert.isUndefined(await idb.league.get("players", p.pid));
	}
});

test("a row the pro league has saved as its own survives the college save", async () => {
	await runOffseason(SEASON, { draft: draft() });
	const [promoted] = await takeDraftClass(SEASON);
	const pro = { ...promoted!, tid: 3 };
	await idb.league.put("players", pro);
	await commitPending();

	assert.deepStrictEqual(await idb.league.get("players", pro.pid), pro);
});

test("a reload after the depart step ends with the same classes", async () => {
	await runOffseason(SEASON, { draft: draft() });
	const straight = pidsOf(await readWaitingPlayers());

	await restore(base);
	await runOffseasonUntil(SEASON, DEPART_ONLY, { draft: draft() });
	await commitPending();
	await runOffseason(SEASON, { draft: draft() });

	assert.deepStrictEqual(pidsOf(await readWaitingPlayers()), straight);
});

test("a replay after the pool became pro rows promotes nobody new", async () => {
	await runOffseason(SEASON, { draft: draft() });
	const pool = pidsOf(await waitingAs("pool"));

	await restore(base);
	await Promise.all(pool.map((pid) => idb.league.delete("players", pid)));
	await runOffseason(SEASON, { draft: draft(0) });
	const waiting = new Set(pidsOf(await readWaitingPlayers()));

	assert.lengthOf(await waitingAs("pool"), 0);
	assert.lengthOf(await waitingAs("undrafted"), UNDRAFTED);
	assert.isFalse(pool.some((pid) => waiting.has(pid)));
});

test("an offseason without a draft keeps nobody waiting", async () => {
	await runOffseason(SEASON);

	assert.lengthOf(await readWaitingPlayers(), 0);
});

test("a class nobody took is deleted by the next offseason", async () => {
	await runOffseason(SEASON, { draft: draft() });
	await runOffseason(SEASON + 1);

	assert.lengthOf(await readWaitingPlayers(), 0);
});
