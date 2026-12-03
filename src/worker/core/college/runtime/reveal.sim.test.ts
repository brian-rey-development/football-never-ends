import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import type { CollegeSeason, CollegeWeek } from "@fne/college";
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
import { commitPending, discardPending, readRecord } from "../io/db.ts";
import college from "../index.ts";
import {
	SEASON_WEEKS,
	toPerson,
	buildLeaders,
	leadersOf,
	type SeasonSim,
	playedGames,
	buildStandings,
} from "@fne/college";
import { revealAll, revealNextWeek, revealThrough } from "./reveal.ts";
import { loadSeasonInput, resumeSeason, simulateSeason } from "./season.ts";
import { buildWorld } from "./world.ts";

const LID = 7821;
const SEASON = 2027;
const LEAGUE_SEED = 912;
const PRO_SEED = 7;
const SEEDS = PROGRAMS.slice(0, 8);
// In the regular season, at its end, between the title games and the playoff, and before the final
const STOPS = [1, 7, 13, 14, 17];
const STAGED_AND_LOST = 2;

type Dump = Awaited<ReturnType<typeof dump>>;
type Saved = { weeks: CollegeWeek[]; doc: CollegeSeason };

let base: Dump;
let straight: Saved;
let sim: SeasonSim;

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

const saved = async (): Promise<Saved> => {
	await commitPending();
	return {
		weeks: await idb.league.getAll("collegeWeeks"),
		doc: (await idb.league.get("collegeSeasons", SEASON))!,
	};
};

// What a reload leaves: the database as it was saved, and nothing in memory
const reload = () => discardPending();

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	await buildWorld(SEASON, SEEDS);
	await commitPending();
	base = await dump();
	sim = simulateSeason(await loadSeasonInput(SEASON));
	await revealAll(SEASON);
	straight = await saved();
});

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

beforeEach(async () => {
	await restore(base);
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
});

test("each call reveals the next week, and eighteen of them reveal the season", async () => {
	for (let week = 1; week <= SEASON_WEEKS; week++) {
		assert.strictEqual(await revealNextWeek(SEASON), week);
		const doc = (await readRecord("collegeSeasons", SEASON))!;
		assert.strictEqual(doc.revealedWeek, week);
		assert.isDefined(await readRecord("collegeWeeks", [SEASON, week]));
	}
	assert.deepStrictEqual(await saved(), straight);
});

test("the revealed season is the simulated one", async () => {
	assert.lengthOf(straight.weeks, SEASON_WEEKS);
	await revealAll(SEASON);
	for (const result of sim.weeks) {
		assert.deepStrictEqual(
			await college.service.getWeek(SEASON, result.week),
			result,
		);
	}
});

test("the document holds standings that match the results, a ranking for each week, leaders and a champion", () => {
	const { doc } = straight;
	const teams = [...sim.records.keys()].map((ctid) => ({ ctid }));
	assert.strictEqual(doc.revealedWeek, SEASON_WEEKS);
	assert.sameDeepMembers(
		doc.standings!.map(({ ctid, won, lost }) => ({ ctid, won, lost })),
		teams.map(({ ctid }) => ({ ctid, ...sim.records.get(ctid)! })),
	);
	assert.deepStrictEqual(
		doc.rankings!.map((ranking) => ranking.week),
		sim.weeks.map((result) => result.week),
	);
	assert.isAbove(doc.leaders!.length, 0);
	assert.isAbove(doc.leaders![0]!.players.length, 0);
	const final = sim.weeks.at(-1)!.games[0]!;
	const winner = final.score[0] > final.score[1] ? final.home : final.away;
	assert.strictEqual(doc.postseason!.champion, winner);
});

test("the leaders of each week are those of the totals through that week", async () => {
	const input = await loadSeasonInput(SEASON);
	const people = new Map(input.players.map((p) => [p.pid, toPerson(p)]));
	for (let week = 1; week <= SEASON_WEEKS; week++) {
		await revealNextWeek(SEASON);
		const { totals } = resumeSeason(input, sim.weeks.slice(0, week)).sim;
		const doc = (await readRecord("collegeSeasons", SEASON))!;
		assert.deepStrictEqual(doc.leaders, leadersOf(totals, people));
	}
});

test("the awards are named with the last week, since nothing after it can change them", async () => {
	await revealThrough(SEASON, SEASON_WEEKS - 1);
	assert.isUndefined((await readRecord("collegeSeasons", SEASON))!.awards);

	await revealAll(SEASON);
	const { awards } = (await readRecord("collegeSeasons", SEASON))!;
	assert.isAbove(awards!.length, 0);
});

test("the standings of a week count only the weeks revealed", async () => {
	await revealThrough(SEASON, 3);
	const doc = (await readRecord("collegeSeasons", SEASON))!;
	const teams = await college.service.getTeams();
	assert.strictEqual(doc.revealedWeek, 3);
	assert.sameDeepMembers(
		doc.standings!,
		buildStandings(teams, playedGames(sim.weeks.slice(0, 3))),
	);
	assert.isUndefined(await readRecord("collegeWeeks", [SEASON, 4]));
	assert.deepStrictEqual(await college.service.getSeason(SEASON), doc);
});

test("revealing a finished season does nothing", async () => {
	await revealAll(SEASON);
	assert.isUndefined(await revealNextWeek(SEASON));
	await revealThrough(SEASON, SEASON_WEEKS);
	assert.deepStrictEqual(await saved(), straight);
});

test.each(STOPS)(
	"a save and a reload after week %i gives the same season",
	async (stop) => {
		await revealThrough(SEASON, stop);
		await commitPending();
		reload();
		await revealAll(SEASON);
		assert.deepStrictEqual(await saved(), straight);
	},
);

test.each(STOPS)(
	"weeks revealed after week %i and lost before a save are played again the same",
	async (stop) => {
		await revealThrough(SEASON, stop);
		await commitPending();
		await revealThrough(SEASON, stop + STAGED_AND_LOST);
		reload();
		assert.strictEqual(
			(await readRecord("collegeSeasons", SEASON))!.revealedWeek,
			stop,
		);
		await revealAll(SEASON);
		assert.deepStrictEqual(await saved(), straight);
	},
);

test("revealing does not change a row", async () => {
	await revealAll(SEASON);
	await commitPending();
	assert.deepStrictEqual(await idb.league.getAll("players"), base.players);
});

test("the pro random stream does not move", async () => {
	const withWeeks = await withSeededRandom(PRO_SEED, async () => {
		await revealThrough(SEASON, 2);
		return Math.random();
	});
	const without = await withSeededRandom(PRO_SEED, () => Math.random());
	assert.strictEqual(withWeeks, without);
});

test("a reveal asked for before a discard stages nothing", async () => {
	const asked = revealNextWeek(SEASON);
	discardPending();
	assert.isUndefined(await asked);
	assert.isUndefined(await readRecord("collegeSeasons", SEASON));
});

test.each(STOPS)(
	"the leaders after week %i are those of a sort over every player",
	async (stop) => {
		await revealThrough(SEASON, stop);
		const doc = (await readRecord("collegeSeasons", SEASON))!;
		const input = await loadSeasonInput(SEASON);
		const { totals } = resumeSeason(input, sim.weeks.slice(0, stop)).sim;
		assert.deepStrictEqual(
			doc.leaders,
			buildLeaders(totals, input.players.map(toPerson)),
		);
	},
);
