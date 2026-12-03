import { assert, beforeAll, test } from "vitest";
import type { CollegeTeam } from "@fne/college";
import { resetG } from "../../../../test/helpers.ts";
import { loadNames } from "../../../util/loadNames.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import {
	buildPostseason,
	FIRST_ROUND_WEEK,
	playoffField,
	postseasonGames,
	SEASON_WEEKS,
	TITLE_WEEK,
	withSeededStream,
	buildSchedule,
	type ScheduledGame,
	buildStandings,
	type PlayedGame,
} from "@fne/college";
import { createPrograms } from "../ports/programs.ts";
const SEASON = 2031;
const SEED = 3;
const BOWL_WINS = 6;
const FIELD = 12;
const BYES = 4;
const CONFERENCES = 10;
const UPSET_SEED = 12;

let teams: CollegeTeam[];
let regular: PlayedGame[];

const prestigeOf = (ctid: number) => teams[ctid]!.prestige;

// The stronger program wins, unless the game is in `upsets`
const play = (game: ScheduledGame, upsets = new Set<number>()): PlayedGame => {
	const better =
		prestigeOf(game.home) - prestigeOf(game.away) || game.away - game.home;
	const homeWins =
		better > 0 !== (upsets.has(game.home) || upsets.has(game.away));
	return { ...game, score: homeWins ? [31, 17] : [17, 31] };
};

type Scored = { home: number; away: number; score?: [number, number] };

const winner = ({ home, away, score }: Scored) =>
	score![0] > score![1] ? home : away;

const playedThrough = (last: number, upsets = new Set<number>()) => {
	const played = [...regular];
	for (let week = TITLE_WEEK; week <= last; week++) {
		const weekUpsets = week === FIRST_ROUND_WEEK ? upsets : new Set<number>();
		postseasonGames(week, teams, played).forEach((game) =>
			played.push(play(game, weekUpsets)),
		);
	}
	return played;
};

const inWeek = (played: PlayedGame[], week: number) =>
	played.filter((game) => game.week === week);

const sides = (games: { home: number; away: number }[]) =>
	games.flatMap((game) => [game.home, game.away]);

beforeAll(async () => {
	resetG();
	const bioInfo = await loadNames();
	withSeededStream(SEED, (rng) => {
		teams = createPrograms(rng, SEASON, bioInfo, PROGRAMS);
		regular = buildSchedule(rng, teams).map((game) => play(game));
	});
});

test("ten title games are played between the two division winners of a conference, on neutral ground", () => {
	const games = postseasonGames(TITLE_WEEK, teams, regular);
	assert.lengthOf(games, CONFERENCES);
	for (const game of games) {
		const [home, away] = [teams[game.home]!, teams[game.away]!];
		assert.strictEqual(home.conference, away.conference);
		assert.notStrictEqual(home.division, away.division);
		assert.isTrue(game.neutral);
		assert.include(game.label, home.conference);
	}
});

test("the playoff takes twelve teams, five conference champions among them", () => {
	const played = playedThrough(TITLE_WEEK);
	const field = playoffField(teams, played);
	const champions = new Set(inWeek(played, TITLE_WEEK).map(winner));
	assert.lengthOf(field, FIELD);
	assert.strictEqual(new Set(field).size, FIELD);
	assert.isAtLeast(field.filter((ctid) => champions.has(ctid)).length, 5);
});

test("in the first round seeds five to twelve play at the better seed, and the top four rest", () => {
	const played = playedThrough(TITLE_WEEK);
	const field = playoffField(teams, played);
	const games = postseasonGames(FIRST_ROUND_WEEK, teams, played).filter(
		(game) => game.label !== "Bowl",
	);
	assert.deepStrictEqual(
		games.map((game) => [game.home, game.away]),
		[
			[field[4], field[11]],
			[field[5], field[10]],
			[field[6], field[9]],
			[field[7], field[8]],
		],
	);
	assert.isTrue(games.every((game) => !game.neutral));
	for (const idle of field.slice(0, BYES)) {
		assert.notInclude(sides(games), idle);
	}
});

test("bowls take every other team with six wins, and nobody plays twice that week", () => {
	const played = playedThrough(TITLE_WEEK);
	const field = new Set(playoffField(teams, played));
	const games = postseasonGames(FIRST_ROUND_WEEK, teams, played);
	const bowls = games.filter((game) => game.label === "Bowl");
	const wins = new Map(
		buildStandings(teams, played).map((row) => [row.ctid, row.won]),
	);
	assert.isAbove(bowls.length, 10);
	for (const ctid of sides(bowls)) {
		assert.isAtLeast(wins.get(ctid)!, BOWL_WINS);
		assert.isFalse(field.has(ctid));
	}
	assert.strictEqual(new Set(sides(games)).size, sides(games).length);
});

test("the bracket is never seeded again after an upset", () => {
	const field = playoffField(teams, playedThrough(TITLE_WEEK));
	const upset = new Set([field[UPSET_SEED - 1]!]);
	const played = playedThrough(FIRST_ROUND_WEEK + 1, upset);
	const quarters = inWeek(played, FIRST_ROUND_WEEK + 1);
	assert.lengthOf(quarters, 4);
	const ofFourth = quarters.find((game) => sides([game]).includes(field[3]!))!;
	assert.include(sides([ofFourth]), field[UPSET_SEED - 1]);
	assert.isTrue(quarters.every((game) => game.neutral));
});

test("one champion comes out, having won every playoff game he played", () => {
	const played = playedThrough(SEASON_WEEKS);
	const post = buildPostseason(teams, played);
	assert.lengthOf(post.titleGames, CONFERENCES);
	assert.deepStrictEqual(
		post.playoff.rounds.map((round) => round.length),
		[4, 4, 2, 1],
	);
	assert.lengthOf(post.playoff.seeds, FIELD);
	const final = inWeek(played, SEASON_WEEKS);
	assert.lengthOf(final, 1);
	assert.strictEqual(post.champion, winner(final[0]!));
	const games = post.playoff.rounds.flat();
	const lost = games.filter(
		(game) =>
			sides([game]).includes(post.champion!) && winner(game) !== post.champion,
	);
	assert.lengthOf(lost, 0);
	assert.lengthOf(postseasonGames(SEASON_WEEKS + 1, teams, played), 0);
});

test("a postseason that has not started has no games and no champion", () => {
	const post = buildPostseason(teams, regular);
	assert.deepStrictEqual(post.titleGames, []);
	assert.deepStrictEqual(post.playoff.seeds, []);
	assert.isUndefined(post.champion);
});

test("a small world plays one title game for its conference and a playoff of four", () => {
	const small = teams.slice(0, 8);
	const games = withSeededStream(SEED, (rng) => buildSchedule(rng, small)).map(
		(game) => play(game),
	);
	const titles = postseasonGames(TITLE_WEEK, small, games);
	assert.lengthOf(titles, 1);
	const played = [...games, ...titles.map((game) => play(game))];
	assert.lengthOf(playoffField(small, played), 4);
});
