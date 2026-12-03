import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import type { Player } from "../../../../common/types/player.ts";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import { withSeededRandom } from "../../../../test/helpers.ts";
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
	readAllRecords,
	readCollegeWorld,
	readRecord,
	readWaitingPlayers,
	stagePatch,
	stageRecord,
	updateSeasonDoc,
} from "../io/db.ts";
import {
	OFFSEASON_STEPS,
	runOffseason,
	runOffseasonUntil,
} from "./offseason.ts";
import {
	STARTERS,
	PLAN_POSITIONS,
	POSITION_PLAN,
	ROSTER_SIZE,
	chooseDeparture,
	collegeViewOf,
	leavesNow,
	withSeededStream,
} from "@fne/college";
import { createPrograms } from "../ports/programs.ts";
import { leagueCollegeSeed } from "../io/seed.ts";
import { WARMUP_OFFSEASONS, warmupTarget } from "./world.ts";
const LID = 7812;
const TEAMS = 8;
const FIRST = 2020;
const BASE_LAST = 2023;
const REPLAYED = 2024;
const LEAGUE_SEED = 4711;
const POOL_ROOM = 40;
const UNDRAFTED_PLACES = 15;
const PRO_SEED = 99;
const MAX_SEASONS_BEHIND = 3;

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

const seedTeams = async () => {
	const teams = withSeededStream(LEAGUE_SEED, (rng) =>
		createPrograms(rng, FIRST, local.playerBioInfo!, PROGRAMS.slice(0, TEAMS)),
	);
	teams.forEach((team) => stageRecord("collegeTeams", team));
	await commitPending();
};

const players = async () => {
	const rows: Player[] = [];
	await forEachCollegePlayer((batch) => {
		rows.push(...batch);
	});
	return rows;
};

const rosterOf = (rows: Player[], ctid: number) =>
	rows.filter((p) => p.collegeCareer!.ctid === ctid);

const assertFullRosters = (rows: Player[]) => {
	for (let ctid = 0; ctid < TEAMS; ctid++) {
		const roster = rosterOf(rows, ctid);
		assert.strictEqual(roster.length, ROSTER_SIZE, `program ${ctid}`);
		for (const pos of PLAN_POSITIONS) {
			const count = roster.filter((p) => p.ratings.at(-1)!.pos === pos).length;
			assert.strictEqual(count, POSITION_PLAN[pos], `program ${ctid} ${pos}`);
		}
	}
};

let empty: Dump;
let base: Dump;
let reference: Dump;

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	await seedTeams();
	empty = await dump();
	for (let season = FIRST; season <= BASE_LAST; season++) {
		await runOffseason(season);
	}
	await commitPending();
	base = await dump();
	await runOffseason(REPLAYED);
	await commitPending();
	reference = await dump();
});

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

beforeEach(() => restore(base));

test("one offseason fills every program on the position plan", async () => {
	await restore(empty);
	await runOffseason(FIRST);
	const rows = await players();

	assertFullRosters(rows);
	assert.isTrue(rows.every((p) => p.collegeCareer!.intakeSeason === FIRST + 1));
	assert.isTrue(rows.every((p) => p.ratings.at(-1)!.season === FIRST + 1));
	assert.strictEqual(
		(await readRecord("collegeSeasons", FIRST))?.offseasonStep,
		OFFSEASON_STEPS.length,
	);
	const roster = (await readRecord("collegeRosters", FIRST + 1))!;
	assert.strictEqual(roster.pid.length, TEAMS * ROSTER_SIZE);
});

// A position keeps its starters and half as many again able to play, and the rest of it may sit a season out
const mayRedshirt = PLAN_POSITIONS.reduce((sum, pos) => {
	const mustPlay = STARTERS[pos] + Math.ceil(STARTERS[pos] / 2);
	return sum + Math.max(0, POSITION_PLAN[pos] - mustPlay);
}, 0);

test("true freshmen who do not start are redshirted and do not use a season", async () => {
	await restore(empty);
	await runOffseason(FIRST);
	const shirts = (await players()).filter((p) => p.collegeCareer!.redshirted);
	assert.isAbove(shirts.length, 0);
	assert.isAtMost(shirts.length, TEAMS * mayRedshirt);

	await runOffseason(FIRST + 1);
	const after = new Map((await players()).map((p) => [p.pid, p]));
	for (const p of shirts) {
		assert.strictEqual(after.get(p.pid)!.collegeCareer!.seasonsPlayed, 0);
	}
	const played = [...after.values()].filter(
		(p) => p.collegeCareer!.intakeSeason === FIRST + 1,
	);
	assert.isTrue(played.some((p) => p.collegeCareer!.seasonsPlayed === 1));
});

test("every player develops one season and keeps his history", async () => {
	const before = new Map((await players()).map((p) => [p.pid, p]));
	await runOffseason(REPLAYED);
	for (const p of await players()) {
		const old = before.get(p.pid);
		if (!old) {
			assert.strictEqual(p.ratings.length, 1);
			continue;
		}
		assert.strictEqual(p.ratings.length, old.ratings.length + 1);
		assert.strictEqual(p.ratings.at(-1)!.season, REPLAYED + 1);
		assert.deepStrictEqual(p.ratings.slice(0, -1), old.ratings);
		assert.strictEqual(p.ratings.at(-1)!.pos, old.ratings.at(-1)!.pos);
	}
});

test("a player leaves after his fourth played season, and nobody stays longer", async () => {
	const before = await players();
	const leaving = before.filter((p) => leavesNow(p, REPLAYED));
	assert.isAbove(leaving.length, TEAMS * 20);

	await runOffseason(REPLAYED);
	const after = await players();
	const pids = new Set(after.map((p) => p.pid));
	assert.isFalse(leaving.some((p) => pids.has(p.pid)));
	assertFullRosters(after);
	for (const p of after) {
		assert.isAtMost(p.collegeCareer!.seasonsPlayed, MAX_SEASONS_BEHIND);
	}
});

test("the names of the players who leave stay on the document of their last season", async () => {
	const before = await players();
	const leaving = before.filter((p) => leavesNow(p, REPLAYED));
	await runOffseasonUntil(REPLAYED, 1);
	const stayed = new Set((await players()).map((p) => p.pid));
	const gone = before.filter((p) => !stayed.has(p.pid));
	const { departed } = (await readRecord("collegeSeasons", REPLAYED))!;
	assert.strictEqual(Object.keys(departed!).length, gone.length);
	for (const p of [...leaving, ...gone]) {
		assert.strictEqual(departed![p.pid], `${p.firstName} ${p.lastName}`);
	}
});

test("some players with seasons left declare for the draft and leave early", async () => {
	const before = await players();
	await runOffseasonUntil(REPLAYED, 1);
	const stayed = new Set((await players()).map((p) => p.pid));
	const early = before.filter(
		(p) => !stayed.has(p.pid) && !leavesNow(p, REPLAYED),
	);
	assert.isAbove(early.length, 0);
	assert.isTrue(
		early.every((p) => REPLAYED - p.collegeCareer!.intakeSeason >= 2),
	);
});

test("only the latest finished season keeps the names of those who left", async () => {
	await runOffseason(REPLAYED);
	await runOffseason(REPLAYED + 1);
	const older = (await readRecord("collegeSeasons", REPLAYED))!;
	const latest = (await readRecord("collegeSeasons", REPLAYED + 1))!;
	assert.isFalse("departed" in older);
	assert.isAbove(Object.keys(latest.departed!).length, 0);
});

test("rosters stay full for years, and every season gets a roster record", async () => {
	for (let season = REPLAYED; season < REPLAYED + 4; season++) {
		await runOffseason(season);
		assertFullRosters(await players());
		const record = (await readRecord("collegeRosters", season + 1))!;
		assert.strictEqual(record.pid.length, TEAMS * ROSTER_SIZE);
	}
});

for (const [index, name] of OFFSEASON_STEPS.entries()) {
	test(`a reload after the ${name} step ends with the same world`, async () => {
		await runOffseasonUntil(REPLAYED, index + 1);
		await commitPending();
		discardPending();
		await runOffseason(REPLAYED);
		await commitPending();
		assert.deepStrictEqual(await dump(), reference);
	});

	test(`a ${name} step that was never saved is redone the same way`, async () => {
		await runOffseasonUntil(REPLAYED, index + 1);
		discardPending();
		await runOffseason(REPLAYED);
		await commitPending();
		assert.deepStrictEqual(await dump(), reference);
	});
}

test("an offseason saved in the middle of a step order is not repeated", async () => {
	await runOffseasonUntil(REPLAYED, 2);
	await commitPending();
	assert.strictEqual(
		(await idb.league.get("collegeSeasons", REPLAYED))?.offseasonStep,
		2,
	);
});

test("running the offseason twice changes nothing the second time", async () => {
	await runOffseason(REPLAYED);
	await commitPending();
	await runOffseason(REPLAYED);
	await commitPending();
	assert.deepStrictEqual(await dump(), reference);
});

test("the pro random stream does not move", async () => {
	const withOffseason = await withSeededRandom(PRO_SEED, async () => {
		await runOffseason(REPLAYED);
		return Math.random();
	});
	const without = await withSeededRandom(PRO_SEED, () => Math.random());
	assert.strictEqual(withOffseason, without);
});

test("another league seed gives another world", async () => {
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED + 1);
	try {
		await runOffseason(REPLAYED);
		await commitPending();
		assert.notDeepEqual((await dump()).players, reference.players);
	} finally {
		g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	}
});

test("a roster target below the plan holds the intake back", async () => {
	await restore(empty);
	await runOffseason(FIRST, { rosterTarget: () => 1 });
	const rows = await players();
	assert.strictEqual(rows.length, TEAMS * PLAN_POSITIONS.length);
	const record = (await readRecord("collegeRosters", FIRST + 1))!;
	assert.strictEqual(record.pid.length, 0);
});

test("the pid of a player who left is never given to a recruit", async () => {
	const before = new Set((await players()).map((p) => p.pid));
	await runOffseasonUntil(REPLAYED, 1);
	await commitPending();
	discardPending();
	await runOffseason(REPLAYED);

	const recruits = (await players()).filter(
		(p) => p.collegeCareer!.intakeSeason === REPLAYED + 1,
	);
	assert.isAbove(recruits.length, 0);
	assert.deepStrictEqual(
		recruits.filter((p) => before.has(p.pid)),
		[],
	);
});

test("an offseason marker keeps what the season document already held", async () => {
	await updateSeasonDoc(REPLAYED, (doc) => ({
		...doc,
		revealedWeek: 18,
		closed: true,
		standings: [
			{ ctid: 0, won: 9, lost: 3, confWon: 6, confLost: 2, pf: 300, pa: 200 },
		],
	}));
	await runOffseason(REPLAYED);
	const doc = (await readRecord("collegeSeasons", REPLAYED))!;
	assert.strictEqual(doc.offseasonStep, OFFSEASON_STEPS.length);
	assert.strictEqual(doc.revealedWeek, 18);
	assert.lengthOf(doc.standings!, 1);
});

test("two updates of a season document in one tick keep both changes", async () => {
	await Promise.all([
		updateSeasonDoc(REPLAYED, (doc) => ({ ...doc, revealedWeek: 3 })),
		updateSeasonDoc(REPLAYED, (doc) => ({ ...doc, closed: true })),
	]);
	const doc = (await readRecord("collegeSeasons", REPLAYED))!;
	assert.strictEqual(doc.revealedWeek, 3);
	assert.isTrue(doc.closed);
});

test("a season document made before any offseason carries the next free pid", async () => {
	const highest = Math.max(...(await players()).map((p) => p.pid));
	await updateSeasonDoc(REPLAYED + 1, (doc) => ({ ...doc, revealedWeek: 1 }));
	const doc = (await readRecord("collegeSeasons", REPLAYED + 1))!;
	assert.isAbove(doc.nextPid, highest);
	assert.strictEqual(doc.offseasonStep, 0);
});

const NOTE = "worth a second look";
const MIN_SHARE = 0.09;
const MAX_SHARE = 0.16;
const SHARE_SEASONS = 4;

// Gives every player a season row at his program, a watch flag and a note, as a played and followed world would
const followEveryone = async (season: number) => {
	for (const p of await players()) {
		const ctid = p.collegeCareer!.ctid;
		const row = {
			season,
			ctid,
			gp: 12,
			gs: 12,
			stats: {},
			age: 20,
			sos: 0,
			share: 0,
			adjusted: 0,
			injuries: [],
		};
		const collegeCareer = {
			...p.collegeCareer!,
			seasons: [...p.collegeCareer!.seasons, row],
		};
		stagePatch(p.pid, { set: { collegeCareer, watch: 1, note: NOTE } });
	}
};

const movedIn = (rows: Player[], before: Map<number, Player>, season: number) =>
	rows
		.filter((p) => {
			const old = before.get(p.pid);
			return (
				old &&
				p.collegeCareer!.transfers.length > old.collegeCareer!.transfers.length
			);
		})
		.map((p) => ({ p, old: before.get(p.pid)!, season }));

test("some players transfer, each with the new program on his row and his seasons left under the old one", async () => {
	await followEveryone(REPLAYED);
	const before = new Map((await players()).map((p) => [p.pid, p]));
	await runOffseason(REPLAYED);
	const rows = await players();
	const names = new Map(
		(await readAllRecords("collegeTeams")).map((team) => [
			team.ctid,
			team.name,
		]),
	);
	const movers = movedIn(rows, before, REPLAYED);
	assert.isAbove(movers.length, 0);
	for (const { p, old } of movers) {
		const career = p.collegeCareer!;
		const entry = career.transfers.at(-1)!;
		assert.deepStrictEqual(entry, {
			season: REPLAYED + 1,
			fromCtid: old.collegeCareer!.ctid,
			toCtid: career.ctid,
		});
		assert.notStrictEqual(career.ctid, old.collegeCareer!.ctid);
		assert.strictEqual(p.college, names.get(career.ctid));
		assert.deepStrictEqual(career.seasons, old.collegeCareer!.seasons);
		assert.strictEqual(career.seasons.at(-1)!.ctid, old.collegeCareer!.ctid);
	}
	assertFullRosters(rows);
});

test("a watch flag and a note set before the offseason stay on a player who transferred", async () => {
	await followEveryone(REPLAYED);
	const before = new Map((await players()).map((p) => [p.pid, p]));
	await runOffseason(REPLAYED);
	const movers = movedIn(await players(), before, REPLAYED);
	assert.isAbove(movers.length, 0);
	for (const { p } of movers) {
		assert.strictEqual(p.watch, 1);
		assert.strictEqual(p.note, NOTE);
	}
});

test("the roster of the next season lists a transferred player under his new program", async () => {
	const before = new Map((await players()).map((p) => [p.pid, p]));
	await runOffseason(REPLAYED);
	const movers = movedIn(await players(), before, REPLAYED);
	const record = (await readRecord("collegeRosters", REPLAYED + 1))!;
	assert.isAbove(movers.length, 0);
	for (const { p } of movers) {
		const row = record.pid.indexOf(p.pid);
		assert.isAtLeast(row, 0);
		assert.strictEqual(record.ctid[row], p.collegeCareer!.ctid);
	}
});

const transfersOf = (rows: Player[]) =>
	rows
		.filter((p) => p.collegeCareer!.transfers.length > 0)
		.map((p) => [p.pid, p.collegeCareer!.transfers]);

test("an offseason replayed from the marker before recruiting gives the same transfers", async () => {
	await runOffseasonUntil(REPLAYED, OFFSEASON_STEPS.indexOf("recruit"));
	await commitPending();
	discardPending();
	await runOffseason(REPLAYED);
	await commitPending();
	const replayed = transfersOf((await dump()).players);
	assert.isAbove(replayed.length, 0);
	assert.deepStrictEqual(replayed, transfersOf(reference.players));
});

const BIG_WORLD = 24;
const NEW_COACH_EVERY = 12;

const seedBigWorld = async () => {
	await restore(empty);
	const teams = withSeededStream(LEAGUE_SEED, (rng) =>
		createPrograms(
			rng,
			FIRST,
			local.playerBioInfo!,
			PROGRAMS.slice(0, BIG_WORLD),
		),
	);
	teams.forEach((team) => stageRecord("collegeTeams", team));
	await commitPending();
};

const growBigWorld = async () => {
	await seedBigWorld();
	for (let year = 1; year <= WARMUP_OFFSEASONS; year++) {
		await runOffseason(FIRST + year - 1, { rosterTarget: warmupTarget(year) });
	}
};

// The offseasons here are not played, so no program changes its coach by itself
const hireCoaches = async (season: number) => {
	const teams = await readAllRecords("collegeTeams");
	for (const team of teams.filter((t) => t.ctid % NEW_COACH_EVERY === 0)) {
		const regime = { ...team.regime, startSeason: season + 1 };
		stageRecord("collegeTeams", { ...team, regime });
	}
};

test("the share of players who transfer stays inside its band over several offseasons", async () => {
	await growBigWorld();
	for (let i = 0; i < SHARE_SEASONS; i++) {
		const season = FIRST + WARMUP_OFFSEASONS + i;
		const before = new Map((await players()).map((p) => [p.pid, p]));
		await hireCoaches(season);
		await runOffseason(season);
		const rows = await players();
		const staying = rows.filter((p) => before.has(p.pid));
		const moved = movedIn(rows, before, season).length;
		assert.isAtLeast(moved / staying.length, MIN_SHARE, `season ${season}`);
		assert.isAtMost(moved / staying.length, MAX_SHARE, `season ${season}`);
	}
});

const sortedPids = (rows: Player[]) =>
	rows.map((p) => p.pid).sort((a, b) => a - b);

test("the players who wait for the draft and those who are gone are the ones the board picks from every row", async () => {
	const draft = {
		value: (p: Player) => p.ratings.at(-1)!.ovr,
		room: POOL_ROOM,
		undrafted: UNDRAFTED_PLACES,
		teams: TEAMS,
	};
	const before = await players();
	const view = collegeViewOf(
		before,
		REPLAYED,
		leagueCollegeSeed(),
		await readRecord("collegeRosters", REPLAYED),
		await readAllRecords("collegeTeams"),
	);
	const expected = chooseDeparture(view, draft);
	assert.lengthOf(expected.pool, POOL_ROOM);
	assert.lengthOf(expected.undrafted, UNDRAFTED_PLACES);
	assert.isAbove(expected.gone.length, 0);

	await runOffseasonUntil(REPLAYED, 1, { draft });
	const [active, waiting] = [await players(), await readWaitingPlayers()];
	const waitingAs = (as: "pool" | "undrafted") =>
		waiting.filter((p) => p.collegeCareer!.left?.as === as);
	assert.deepStrictEqual(
		sortedPids(waitingAs("pool")),
		sortedPids(expected.pool),
	);
	assert.deepStrictEqual(
		sortedPids(waitingAs("undrafted")),
		sortedPids(expected.undrafted),
	);
	assert.deepStrictEqual(sortedPids(active), sortedPids(expected.stays));
});

test("one read of the college rows splits them into those on a roster and those who wait", async () => {
	await runOffseasonUntil(REPLAYED, 1, {
		draft: { value: () => 1, room: POOL_ROOM, undrafted: 0, teams: TEAMS },
	});
	const { active, waiting } = await readCollegeWorld();
	assert.lengthOf(waiting, POOL_ROOM);
	assert.isTrue(waiting.every((p) => p.collegeCareer!.left !== undefined));
	assert.isTrue(active.every((p) => p.collegeCareer!.left === undefined));
	assert.deepStrictEqual(sortedPids(await players()), sortedPids(active));
});
