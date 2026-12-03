import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
import {
	closeFakeLeague,
	openFakeLeague,
} from "../../../../test/fakeLeague.ts";
import g from "../../../util/g.ts";
import local from "../../../util/local.ts";
import { loadNames } from "../../../util/loadNames.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import { commitPending, discardPending, readRecord } from "./db.ts";
import { seasonFacts } from "./facts.ts";
import { revealThrough } from "../runtime/reveal.ts";
import { type SeasonSim } from "@fne/college";
import { loadSeasonInput, simulateSeason } from "../runtime/season.ts";
import { buildWorld } from "../runtime/world.ts";

const LID = 7842;
const SEASON = 2026;
const LEAGUE_SEED = 842;
const SEEDS = PROGRAMS.slice(0, 8);
const FIRST_WEEKS = 5;
const LATER_WEEKS = 9;
const OVERLAP_WEEKS = 10;
const TIMEOUT = 60_000;

let sim: SeasonSim;

const gamesThrough = (week: number) =>
	sim.weeks.filter((result) => result.week <= week);

const pointsFor = (ctid: number, week: number) =>
	gamesThrough(week)
		.flatMap((result) => result.games)
		.reduce(
			(sum, game) =>
				sum +
				(game.home === ctid ? game.score[0] : 0) +
				(game.away === ctid ? game.score[1] : 0),
			0,
		);

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	await buildWorld(SEASON, SEEDS);
	await commitPending();
	sim = simulateSeason(await loadSeasonInput(SEASON));
}, TIMEOUT);

beforeEach(() => {
	discardPending();
});

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

test("a season nobody built has no facts", async () => {
	assert.isUndefined(await seasonFacts(SEASON + 5));
});

test("a season with no week revealed has empty facts", async () => {
	const facts = (await seasonFacts(SEASON))!;
	assert.strictEqual(facts.week, 0);
	assert.lengthOf(facts.games, 0);
	assert.strictEqual(facts.players.size, 0);
});

test(
	"the facts hold every revealed game with its score and what it was",
	async () => {
		await revealThrough(SEASON, FIRST_WEEKS);
		const facts = (await seasonFacts(SEASON))!;
		const played = gamesThrough(FIRST_WEEKS);
		assert.strictEqual(facts.week, FIRST_WEEKS);
		assert.lengthOf(
			facts.games,
			played.reduce((sum, result) => sum + result.games.length, 0),
		);
		const [first] = facts.games;
		const scheduled = played[0]!.scheduled[0]!;
		assert.deepInclude(first, {
			week: 1,
			home: scheduled.home,
			away: scheduled.away,
			conference: scheduled.conference,
			homePts: played[0]!.games[0]!.score[0],
			awayPts: played[0]!.games[0]!.score[1],
		});
	},
	TIMEOUT,
);

test("a program's totals are the sum of its players' lines, and its points are its scores", async () => {
	await revealThrough(SEASON, FIRST_WEEKS);
	const facts = (await seasonFacts(SEASON))!;
	const doc = (await readRecord("collegeSeasons", SEASON))!;
	for (const standing of doc.standings!) {
		const mine = [...facts.players.values()].filter(
			(player) => player.ctid === standing.ctid,
		);
		const yards = mine.reduce((sum, p) => sum + (p.stats.pssYds ?? 0), 0);
		assert.strictEqual(facts.teams.get(standing.ctid)!.pssYds, yards);
		assert.strictEqual(standing.pf, pointsFor(standing.ctid, FIRST_WEEKS));
	}
});

test("a player's totals are the totals of the season so far", async () => {
	await revealThrough(SEASON, FIRST_WEEKS);
	const facts = (await seasonFacts(SEASON))!;
	const doc = (await readRecord("collegeSeasons", SEASON))!;
	const passing = doc.leaders!.find(
		(leader) => leader.category === "Passing Yards",
	)!;
	for (const honor of passing.players) {
		const player = facts.players.get(honor.pid)!;
		assert.strictEqual(player.stats.pssYds, honor.value);
		assert.strictEqual(player.ctid, honor.ctid);
		assert.isAtMost(player.stats.gp!, FIRST_WEEKS);
	}
});

test("the facts are kept between calls and grow with the next weeks", async () => {
	await revealThrough(SEASON, FIRST_WEEKS);
	const before = (await seasonFacts(SEASON))!;
	assert.strictEqual(await seasonFacts(SEASON), before);
	const games = before.games.length;
	await revealThrough(SEASON, LATER_WEEKS);
	const after = (await seasonFacts(SEASON))!;
	assert.strictEqual(after.week, LATER_WEEKS);
	assert.isAbove(after.games.length, games);
	const fresh = gamesThrough(LATER_WEEKS).reduce(
		(sum, result) => sum + result.games.length,
		0,
	);
	assert.lengthOf(after.games, fresh);
});

test("two loads at once count a new week once", async () => {
	await revealThrough(SEASON, OVERLAP_WEEKS);
	const [first, second] = await Promise.all([
		seasonFacts(SEASON),
		seasonFacts(SEASON),
	]);
	const fresh = gamesThrough(OVERLAP_WEEKS).reduce(
		(sum, result) => sum + result.games.length,
		0,
	);
	assert.strictEqual(first!.week, OVERLAP_WEEKS);
	assert.lengthOf(first!.games, fresh);
	assert.lengthOf(second!.games, fresh);
});

test("a discard forgets facts that were built from unsaved weeks", async () => {
	await revealThrough(SEASON, FIRST_WEEKS);
	assert.strictEqual((await seasonFacts(SEASON))!.week, FIRST_WEEKS);
	discardPending();
	const facts = (await seasonFacts(SEASON))!;
	assert.strictEqual(facts.week, 0);
	assert.lengthOf(facts.games, 0);
});
