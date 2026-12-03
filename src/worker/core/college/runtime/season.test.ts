import { afterAll, assert, beforeAll, beforeEach, test } from "vitest";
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
import { GameSim } from "@fne/football/sim";
import type { PlayerGameSim, TeamGameSim } from "@fne/football/sim";
import college from "../index.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import { commitPending, discardPending, hasPending } from "../io/db.ts";
import {
	SEASON_WEEKS,
	TITLE_WEEK,
	GAMES_PER_TEAM,
	REGULAR_WEEKS,
	type LoggedInjury,
	type SeasonSim,
	playedGames,
} from "@fne/college";
import {
	loadSeasonInput,
	openSeason,
	playNextWeek,
	resumeSeason,
	type SeasonInput,
	simulateSeason,
} from "./season.ts";
import { buildWorld } from "./world.ts";

const LID = 7814;
const SEASON = 2026;
const LEAGUE_SEED = 815;
const OTHER_SEED = 816;
const PRO_SEED = 5;
const SEEDS = PROGRAMS.slice(0, 8);
const FIELD_LENGTH = 110;
const ON_FIELD = 11;
// In the regular season, between the title games and the playoff, and before the final
const RESUME_POINTS = [5, 14, 17];

const games = (season: SeasonSim) => season.weeks.flatMap((w) => w.games);

const withoutWeek = ({ week: _week, ...injury }: LoggedInjury) => injury;

let input: SeasonInput;
let sim: SeasonSim;

const dump = async () => ({
	players: await idb.league.getAll("players"),
	stores: await Promise.all(
		COLLEGE_STORE_NAMES.map((store) => idb.league.getAll(store)),
	),
});

const linesOf = (season: SeasonSim, pid: number) =>
	season.weeks.flatMap((week) =>
		week.games.flatMap((game) => game.lines.filter((line) => line.pid === pid)),
	);

const isLongest = (key: string) => key.endsWith("Lng");

const playedIn = (season: SeasonSim, week: number) =>
	new Set(
		season.weeks[week - 1]!.games.flatMap((game) =>
			game.lines.map((line) => line.pid),
		),
	);

beforeAll(async () => {
	await openFakeLeague(LID);
	local.playerBioInfo = await loadNames();
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
	await buildWorld(SEASON, SEEDS);
	await commitPending();
	input = await loadSeasonInput(SEASON);
	sim = simulateSeason(input);
});

afterAll(() => {
	discardPending();
	closeFakeLeague();
});

beforeEach(() => {
	g.setWithoutSavingToDB("scoutingSeed", LEAGUE_SEED);
});

test("every program plays 12 games before the postseason, and the league wins as often as it loses", () => {
	assert.lengthOf(sim.weeks, SEASON_WEEKS);
	const regular = sim.weeks.slice(0, REGULAR_WEEKS).flatMap((w) => w.games);
	const records = [...sim.records.values()];
	assert.lengthOf(records, SEEDS.length);
	for (const ctid of sim.records.keys()) {
		const played = regular.filter((g) => g.home === ctid || g.away === ctid);
		assert.lengthOf(played, GAMES_PER_TEAM);
	}
	const sum = (key: "won" | "lost") =>
		records.reduce((total, record) => total + record[key], 0);
	assert.strictEqual(sum("won"), sum("lost"));
});

test("no game ends in a tie", () => {
	for (const game of sim.weeks.flatMap((week) => week.games)) {
		assert.notStrictEqual(game.score[0], game.score[1]);
	}
});

test("a player's season totals are the sum of his game lines, and his longest plays the longest of any game", () => {
	assert.isAbove(sim.totals.size, SEEDS.length * 24);
	for (const [pid, totals] of sim.totals) {
		const summed: Record<string, number> = {};
		for (const line of linesOf(sim, pid)) {
			for (const [key, value] of Object.entries(line.stats)) {
				summed[key] = isLongest(key)
					? Math.max(summed[key] ?? 0, value)
					: (summed[key] ?? 0) + value;
			}
		}
		assert.deepStrictEqual(totals, summed);
	}
});

test("no longest play of a season is longer than the field", () => {
	const longest = [...sim.totals.values()].flatMap((totals) =>
		Object.entries(totals)
			.filter(([key]) => isLongest(key))
			.map(([, value]) => value),
	);
	assert.isAbove(longest.length, 0);
	assert.isAtMost(Math.max(...longest), FIELD_LENGTH);
});

test("a program fields eleven healthy players on every play", () => {
	type Sim = {
		playersOnField: Record<string, PlayerGameSim[]>[];
		team: TeamGameSim[];
	};
	const proto = GameSim.prototype as unknown as {
		updatePlayersOnField: (this: Sim, playType: string) => void;
	};
	const original = proto.updatePlayersOnField;
	const seen = { fields: 0, short: 0, injured: 0 };
	proto.updatePlayersOnField = function (playType) {
		original.call(this, playType);
		for (const t of [0, 1]) {
			const on = Object.values(this.playersOnField[t]!).flat();
			seen.fields += 1;
			seen.short += Number(on.length < ON_FIELD);
			seen.injured += Number(on.some((p) => p.injured));
		}
	};
	try {
		simulateSeason(input);
	} finally {
		proto.updatePlayersOnField = original;
	}
	assert.isAbove(seen.fields, 0);
	assert.strictEqual(seen.short, 0, "fields with fewer than eleven players");
	assert.strictEqual(seen.injured, 0, "fields with an injured player");
});

test("two runs give the same season", () => {
	assert.deepStrictEqual(simulateSeason(input), sim);
});

test("the order in which a week's games are played does not matter", () => {
	assert.deepStrictEqual(simulateSeason(input, { order: "reverse" }), sim);
});

test("a fresh load after a discard gives the same season", async () => {
	discardPending();
	assert.deepStrictEqual(await college.simulateSeason(SEASON), sim);
});

test("another league seed gives another season", async () => {
	g.setWithoutSavingToDB("scoutingSeed", OTHER_SEED);
	const other = simulateSeason(await loadSeasonInput(SEASON));
	assert.notDeepEqual(other.weeks, sim.weeks);
});

test("the rows are unchanged afterwards and nothing is staged", async () => {
	const before = await dump();
	await college.simulateSeason(SEASON);
	assert.isFalse(hasPending());
	assert.deepStrictEqual(await dump(), before);
});

test("the pro random stream does not move", async () => {
	const withSeason = await withSeededRandom(PRO_SEED, () => {
		simulateSeason(input);
		return Math.random();
	});
	const without = await withSeededRandom(PRO_SEED, () => Math.random());
	assert.strictEqual(withSeason, without);
});

test("an injured player misses the weeks his injury lasts", () => {
	const missed = sim.injuries.filter((injury) => injury.week < REGULAR_WEEKS);
	assert.isAbove(missed.length, 0);
	for (const injury of missed) {
		const last = Math.min(REGULAR_WEEKS, injury.week + injury.gamesRemaining);
		for (let week = injury.week + 1; week <= last; week++) {
			assert.isFalse(playedIn(sim, week).has(injury.pid));
		}
	}
});

test("a freshman who redshirts does not play", () => {
	const redshirts = input.players.filter(
		(p) =>
			p.collegeCareer!.redshirted && p.collegeCareer!.intakeSeason === SEASON,
	);
	assert.isAbove(redshirts.length, 0);
	for (const p of redshirts) {
		assert.isFalse(sim.totals.has(p.pid));
	}
});

test("a season whose rosters were never set cannot be loaded", async () => {
	let message = "";
	try {
		await loadSeasonInput(SEASON + 5);
	} catch (error) {
		message = (error as Error).message;
	}
	assert.match(message, /no roster/i);
});

test("a season stepped a week at a time is the same season", () => {
	const state = openSeason(input);
	const weeks = Array.from({ length: SEASON_WEEKS }, () => playNextWeek(state));
	assert.deepStrictEqual(weeks, sim.weeks);
	assert.deepStrictEqual(state.sim, sim);
});

test("a week carries its games, its new injuries and the injuries still running", () => {
	const [first, second] = sim.weeks;
	assert.lengthOf(first!.scheduled, first!.games.length);
	assert.deepStrictEqual(
		first!.scheduled.map((game) => [game.home, game.away]),
		first!.games.map((game) => [game.home, game.away]),
	);
	assert.deepStrictEqual(first!.active, first!.injuries.map(withoutWeek));
	const carried = first!.active.filter((injury) => injury.gamesRemaining > 1);
	for (const injury of carried) {
		const later = second!.active.find((other) => other.pid === injury.pid)!;
		assert.strictEqual(later.gamesRemaining, injury.gamesRemaining - 1);
	}
});

test.each(RESUME_POINTS)(
	"a season resumed after week %i plays the same weeks after it",
	(after) => {
		const state = resumeSeason(input, sim.weeks.slice(0, after));
		const rest = Array.from({ length: SEASON_WEEKS - after }, () =>
			playNextWeek(state),
		);
		assert.deepStrictEqual(rest, sim.weeks.slice(after));
		assert.deepStrictEqual(state.sim, sim);
	},
);

test("the postseason is made from the results, and ends with one national championship game", () => {
	const title = sim.weeks[TITLE_WEEK - 1]!;
	assert.isAbove(title.scheduled.length, 0);
	for (const game of title.scheduled) {
		assert.match(game.label!, /Championship$/);
		assert.isTrue(game.neutral);
	}
	const last = sim.weeks.at(-1)!;
	assert.lengthOf(last.games, 1);
	assert.strictEqual(last.scheduled[0]!.label, "National Championship");
	assert.deepStrictEqual(playedGames(sim.weeks).length, games(sim).length);
});

test("a season stopped after the regular season has thirteen weeks", () => {
	const regular = simulateSeason(input, { through: REGULAR_WEEKS });
	assert.deepStrictEqual(regular.weeks, sim.weeks.slice(0, REGULAR_WEEKS));
});
