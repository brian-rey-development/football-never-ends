import { makeSeededRandom } from "@fne/kernel";
import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import type {
	CollegeSeason,
	CollegeTeam,
	CollegeTeamSeason,
} from "@fne/college";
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
import { closeSeason } from "./closeSeason.ts";
import {
	shareOf,
	strengthOfSchedule,
	withSeededStream,
	driftPrestige,
	updateRegime,
	MIN_SHARE,
	surprises,
	type SeasonSim,
	type PlayedGame,
} from "@fne/college";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import {
	commitPending,
	discardPending,
	hasPending,
	readAllRecords,
	readRecord,
	stageRecord,
} from "../io/db.ts";
import { runOffseason } from "./offseason.ts";
import { revealAll } from "./reveal.ts";
import { loadSeasonInput, simulateSeason } from "./season.ts";
import { buildWorld, PLAYED_WARMUP_SEASONS } from "./world.ts";
import { coachNamer } from "../ports/coachNames.ts";

const LID = 7822;
const SEASON = 2028;
const LEAGUE_SEED = 733;
const PRO_SEED = 11;
const SEEDS = PROGRAMS.slice(0, 8);
const LOST = ["spd", "endu", "thp"] as const;
const COACH_SEEDS = 200;

type Dump = Awaited<ReturnType<typeof dump>>;

let revealed: Dump;
let closed: Dump;
let sim: SeasonSim;
let doc: CollegeSeason;
let before: Map<number, Player>;
let after: Map<number, Player>;
let teams: CollegeTeam[];

const dump = async () => ({
	players: await idb.league.getAll("players"),
	stores: await Promise.all(
		COLLEGE_STORE_NAMES.map((store) => idb.league.getAll(store)),
	),
});

const restore = async (snapshot: Dump) => {
	discardPending();
	const names = ["players", ...COLLEGE_STORE_NAMES] as const;
	await Promise.all(names.map((store) => idb.league.clear(store)));
	const tx = idb.league.transaction(names, "readwrite");
	snapshot.players.forEach((p) => void tx.objectStore("players").put(p));
	COLLEGE_STORE_NAMES.forEach((store, i) => {
		snapshot.stores[i]!.forEach(
			(record) => void tx.objectStore(store).put(record as never),
		);
	});
	await tx.done;
};

const byPid = (players: Player[]) => new Map(players.map((p) => [p.pid, p]));

const rowOf = (p: Player) =>
	p.collegeCareer!.seasons.filter((row) => row.season === SEASON);

const ratingsOf = (p: Player) => p.ratings.at(-1)!;

const lineOf = (program: CollegeTeam) => program.history.at(-1)!;

const team = (history: CollegeTeamSeason[], prestige = 50): CollegeTeam => ({
	...teams[0]!,
	prestige,
	regime: { ...teams[0]!.regime, startSeason: SEASON - history.length + 1 },
	history,
});

const line = (season: number, won: number, level = 50): CollegeTeamSeason => ({
	season,
	won,
	lost: 12 - won,
	confWon: 0,
	confLost: 0,
	rank: 1,
	level,
	coach: "Someone",
});

const years = (won: number) =>
	[3, 2, 1, 0].map((ago) => line(SEASON - ago, won));

const coachChanges = (program: CollegeTeam) =>
	Array.from({ length: COACH_SEEDS }, (_, seed) =>
		withSeededStream(seed + 1, (rng) =>
			updateRegime(rng, program, SEASON, coachNamer(local.playerBioInfo!, rng)),
		),
	).filter((next) => next.regime !== program.regime).length;

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	await buildWorld(SEASON, SEEDS);
	await commitPending();
	sim = simulateSeason(await loadSeasonInput(SEASON));
	await revealAll(SEASON);
	await commitPending();
	revealed = await dump();
	assert.isTrue(await closeSeason(SEASON));
	await commitPending();
	closed = await dump();
	doc = (await readRecord("collegeSeasons", SEASON))!;
	before = byPid(revealed.players);
	after = byPid(closed.players);
	teams = await idb.league.getAll("collegeTeams");
});

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

beforeEach(async () => {
	await restore(closed);
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
});

test("every player with a stat line gets one season row with his totals, and nobody else gets one", () => {
	assert.isAbove(sim.totals.size, 0);
	for (const [pid, p] of after) {
		const rows = rowOf(p);
		const totals = sim.totals.get(pid);
		assert.lengthOf(rows, totals ? 1 : 0);
		if (totals) {
			assert.deepStrictEqual(rows[0]!.stats, totals);
			assert.strictEqual(rows[0]!.gp, totals.gp ?? 0);
			assert.strictEqual(rows[0]!.gs, totals.gs ?? 0);
			assert.strictEqual(rows[0]!.ctid, p.collegeCareer!.ctid);
			assert.strictEqual(rows[0]!.age, SEASON - p.born.year);
		}
	}
});

test("a second close adds nothing", async () => {
	assert.isFalse(await closeSeason(SEASON));
	await commitPending();
	assert.deepStrictEqual(await dump(), closed);
});

test("an injury of the season is on the row of the player", () => {
	assert.isAbove(sim.injuries.length, 0);
	for (const injury of sim.injuries) {
		const [row] = rowOf(after.get(injury.pid)!);
		const found = row!.injuries.find(
			(i) => i.week === injury.week && i.type === injury.type,
		);
		assert.strictEqual(found!.games, injury.gamesRemaining);
	}
});

test("the injuries of the season are added to a player's injury list, with what a lasting one cost", () => {
	for (const pid of new Set(sim.injuries.map((injury) => injury.pid))) {
		const [row] = rowOf(after.get(pid)!);
		const listed = row!.injuries.map(({ week: _, ...injury }) => ({
			season: SEASON,
			...injury,
		}));
		assert.deepStrictEqual(after.get(pid)!.injuries, [
			...before.get(pid)!.injuries,
			...listed,
		]);
	}
});

test("a lasting injury lowers speed, endurance and throwing power, records the drops and never raises potential", () => {
	const lasting = sim.injuries.filter((injury) => injury.ratingLoss);
	assert.isAbove(lasting.length, 0);
	for (const pid of new Set(lasting.map((injury) => injury.pid))) {
		const mine = lasting.filter((injury) => injury.pid === pid);
		const [was, is] = [ratingsOf(before.get(pid)!), ratingsOf(after.get(pid)!)];
		const ratings = [was, is] as unknown as Record<string, number>[];
		for (const key of LOST) {
			const lost = mine.reduce((sum, i) => sum + i.ratingLoss![key], 0);
			assert.strictEqual(
				ratings[1]![key],
				Math.max(0, ratings[0]![key]! - lost),
			);
		}
		assert.isAtMost(is.pot, was.pot);
		const drops = rowOf(after.get(pid)!)[0]!.injuries.filter(
			(i) => i.ovrDrop !== undefined,
		);
		assert.lengthOf(drops, mine.length);
		const sum = (key: "ovrDrop" | "potDrop") =>
			drops.reduce((total, i) => total + i[key]!, 0);
		assert.strictEqual(sum("ovrDrop"), was.ovr - is.ovr);
		assert.strictEqual(sum("potDrop"), was.pot - is.pot);
	}
});

test("a player with no lasting injury keeps his ratings", () => {
	const hurt = new Set(
		sim.injuries.filter((i) => i.ratingLoss).map((i) => i.pid),
	);
	for (const [pid, p] of after) {
		if (!hurt.has(pid)) {
			assert.deepStrictEqual(p.ratings, before.get(pid)!.ratings);
		}
	}
});

test("the awards the close stores are the ones named with the last week", () => {
	const seasons =
		revealed.stores[COLLEGE_STORE_NAMES.indexOf("collegeSeasons")]!;
	const named = (seasons as CollegeSeason[]).find((s) => s.season === SEASON)!;
	assert.deepStrictEqual(doc.awards, named.awards);
});

test("the season is marked closed and its award winners carry the award", () => {
	assert.isTrue(doc.closed);
	assert.isAbove(doc.awards!.length, 0);
	for (const award of doc.awards!) {
		const mine = after.get(award.pid)!.collegeCareer!.awards;
		const type = award.conference
			? `All-${award.conference} First Team`
			: award.type;
		assert.deepInclude(mine, { season: SEASON, type });
	}
	const awarded = [...after.values()]
		.flatMap((p) => p.collegeCareer!.awards)
		.filter((award) => award.season === SEASON);
	assert.lengthOf(awarded, doc.awards!.length);
});

test("the context of a row is its schedule, its share of the work and an adjusted score", () => {
	const rows = [...after.values()].flatMap(rowOf);
	for (const row of rows) {
		assert.isTrue(Number.isFinite(row.sos));
		assert.isTrue(Number.isFinite(row.adjusted));
		assert.isAtLeast(row.share, 0);
		assert.isAtMost(row.share, 1);
	}
	const sosByTeam = new Map(rows.map((row) => [row.ctid, row.sos]));
	assert.isAbove(new Set(sosByTeam.values()).size, 1);
});

test("the shares of everyone who ran for a team sum to one", () => {
	const mine = [...sim.totals].filter(
		([pid]) => before.get(pid)!.collegeCareer!.ctid === 0,
	);
	const whole = { rus: mine.reduce((sum, [, t]) => sum + (t.rus ?? 0), 0) };
	const shares = mine.map(([, totals]) => shareOf(["rus"], totals, whole));
	assert.closeTo(
		shares.reduce((sum, share) => sum + share, 0),
		1,
		1e-9,
	);
});

test("a program that played stronger opponents has the harder schedule", () => {
	const rating = new Map([
		[0, 0],
		[1, 0],
		[2, 10],
		[3, -10],
	]);
	const game = (home: number, away: number): PlayedGame => ({
		week: 1,
		home,
		away,
		score: [21, 14],
		conference: false,
	});
	const sos = strengthOfSchedule([game(0, 2), game(1, 3), game(2, 3)], rating);
	assert.strictEqual(sos.get(0), 10);
	assert.strictEqual(sos.get(1), -10);
	assert.strictEqual(sos.get(2), -5);
});

test("every program gains one line of history with its record, its place and its coach, and champions say so", () => {
	const standings = new Map(doc.standings!.map((row) => [row.ctid, row]));
	for (const program of teams) {
		assert.lengthOf(program.history, PLAYED_WARMUP_SEASONS + 1);
		const season = lineOf(program);
		assert.strictEqual(season.season, SEASON);
		const { won, lost, confWon, confLost } = standings.get(program.ctid)!;
		assert.deepInclude(season, {
			season: SEASON,
			won,
			lost,
			confWon,
			confLost,
		});
		assert.strictEqual(season!.coach, program.regime.coach);
	}
	const ranks = teams.map((program) => lineOf(program).rank);
	assert.sameMembers(
		ranks,
		teams.map((_, i) => i + 1),
	);
	const national = teams.filter((p) => lineOf(p).title === "national");
	assert.deepStrictEqual(
		national.map((p) => p.ctid),
		[doc.postseason!.champion],
	);
	const best = teams.find((p) => lineOf(p).rank === 1)!;
	assert.strictEqual(lineOf(best).level, 100);
});

test("a conference champion keeps that title when it also wins the national one", async () => {
	const teams = await readAllRecords("collegeTeams");
	const doc = (await readRecord("collegeSeasons", SEASON))!;
	const lineOf = (p: (typeof teams)[number]) =>
		p.history.find((line) => line.season === SEASON)!;
	const winners = doc
		.postseason!.titleGames.filter((g) => g.score !== undefined)
		.map((g) => (g.score![0] > g.score![1] ? g.home : g.away));
	assert.isAbove(winners.length, 0);
	assert.sameMembers(
		teams.filter((p) => lineOf(p).conferenceTitle).map((p) => p.ctid),
		winners,
	);
});

test("prestige moves toward the level of the season and stays within 0 to 100", () => {
	const risen = driftPrestige(team([line(SEASON, 12, 100)], 40), SEASON);
	assert.isAbove(risen.prestige, 40);
	assert.isBelow(risen.prestige, 100);
	assert.isAtMost(
		driftPrestige(team([line(SEASON, 12, 100)], 100), SEASON).prestige,
		100,
	);
	assert.isAtLeast(
		driftPrestige(team([line(SEASON, 0, 0)], 0), SEASON).prestige,
		0,
	);
	assert.isBelow(
		driftPrestige(team([line(SEASON, 0, 0)], 40), SEASON).prestige,
		40,
	);
});

test("a program with no line for the season keeps its prestige and its coach", () => {
	const idle = team([line(SEASON - 1, 2, 0)]);
	assert.strictEqual(driftPrestige(idle, SEASON), idle);
	const rng = makeSeededRandom(LEAGUE_SEED);
	assert.strictEqual(
		updateRegime(rng, idle, SEASON, coachNamer(local.playerBioInfo!, rng)),
		idle,
	);
});

test("over 200 seeded seasons a losing program changes coach more often than a winning one", () => {
	const losing = coachChanges(team(years(2)));
	const winning = coachChanges(team(years(10)));
	assert.isAbove(losing, winning * 2);
	assert.isAbove(winning, 0);
	assert.isBelow(losing, COACH_SEEDS);
});

test("a new coach starts the next season and the program keeps its history", () => {
	const program = team(years(1));
	const seed = Array.from({ length: COACH_SEEDS }, (_, i) => i + 1).find(
		(s) =>
			withSeededStream(s, (rng) =>
				updateRegime(
					rng,
					program,
					SEASON,
					coachNamer(local.playerBioInfo!, rng),
				),
			) !== program,
	)!;
	const next = withSeededStream(seed, (rng) =>
		updateRegime(rng, program, SEASON, coachNamer(local.playerBioInfo!, rng)),
	);
	assert.strictEqual(next.regime.startSeason, SEASON + 1);
	assert.deepStrictEqual(next.history, program.history);
});

test("a season cannot be closed before its last week is revealed", async () => {
	await restore({ ...revealed, stores: revealed.stores.map(() => []) });
	let message = "";
	try {
		await closeSeason(SEASON);
	} catch (error) {
		message = (error as Error).message;
	}
	assert.match(message, /revealed/);
});

test("the offseason refuses a season that was played and not closed", async () => {
	await restore(revealed);
	let message = "";
	try {
		await runOffseason(SEASON);
	} catch (error) {
		message = (error as Error).message;
	}
	assert.match(message, /closed/);
});

test("the offseason after a closed season keeps the season rows and sets the next rosters", async () => {
	await runOffseason(SEASON);
	await commitPending();
	assert.isDefined(await readRecord("collegeRosters", SEASON + 1));
	const stayed = (await idb.league.getAll("players")).filter(
		(p) => p.collegeCareer && sim.totals.has(p.pid),
	);
	assert.isAbove(stayed.length, 0);
	for (const p of stayed) {
		assert.lengthOf(rowOf(p), 1);
	}
});

test("closing a season does not move the pro random stream", async () => {
	await restore(revealed);
	const withClose = await withSeededRandom(PRO_SEED, async () => {
		await closeSeason(SEASON);
		return Math.random();
	});
	const without = await withSeededRandom(PRO_SEED, () => Math.random());
	assert.strictEqual(withClose, without);
});

test("every season row gets a surprise, fitted per position on the overall he played with", () => {
	const rows = [...after.values()].flatMap((p) =>
		rowOf(p).map((row) => ({ p, row })),
	);
	assert.isAbove(rows.length, 0);
	const expected = surprises(
		rows.map(({ p, row }) => ({
			pid: p.pid,
			pos: ratingsOf(before.get(p.pid)!).pos,
			ovr: ratingsOf(before.get(p.pid)!).ovr,
			share: row.share,
			adjusted: row.adjusted,
		})),
	);
	for (const { p, row } of rows) {
		assert.strictEqual(row.surprise, expected.get(p.pid));
		if (row.share < MIN_SHARE) {
			assert.strictEqual(row.surprise, 0);
		}
	}
	assert.isTrue(rows.some(({ row }) => row.surprise! > 0));
	assert.isTrue(rows.some(({ row }) => row.surprise! < 0));
});

test("a close that fails halfway leaves nothing staged", async () => {
	await restore(revealed);
	const [program] = await readAllRecords("collegeTeams");
	stageRecord("collegeTeams", {
		...program!,
		history: undefined as unknown as CollegeTeamSeason[],
	});
	await commitPending();
	let failure: unknown;
	try {
		await closeSeason(SEASON);
	} catch (error) {
		failure = error;
	}

	assert.instanceOf(failure, Error);
	assert.isFalse(hasPending());
});
