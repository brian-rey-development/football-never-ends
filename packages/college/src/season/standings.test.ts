import { assert, test } from "vitest";
import type { CollegeTeam } from "../types.ts";
import {
	buildStandings,
	divisionKey,
	divisionOrder,
	type PlayedGame,
	standingsInOrder,
} from "./standings.ts";

const team = (ctid: number, division = "East", conference = "ACC") =>
	({ ctid, conference, division, prestige: 50 }) as CollegeTeam;

const TEAMS = [team(0), team(1), team(2), team(3, "West")];

const game = (
	home: number,
	away: number,
	score: [number, number],
	conference = true,
): PlayedGame => ({ week: 1, home, away, score, conference });

const GAMES = [
	game(0, 1, [28, 14]),
	game(1, 2, [21, 20]),
	game(2, 0, [17, 10]),
	game(3, 0, [3, 35], false),
];

const of = (ctid: number) =>
	buildStandings(TEAMS, GAMES).find((row) => row.ctid === ctid)!;

test("standings add up across the league", () => {
	const rows = buildStandings(TEAMS, GAMES);
	const sum = (pick: (row: (typeof rows)[number]) => number) =>
		rows.reduce((total, row) => total + pick(row), 0);
	assert.lengthOf(rows, TEAMS.length);
	assert.strictEqual(
		sum((r) => r.won),
		sum((r) => r.lost),
	);
	assert.strictEqual(
		sum((r) => r.confWon),
		sum((r) => r.confLost),
	);
	assert.strictEqual(
		sum((r) => r.pf),
		sum((r) => r.pa),
	);
});

test("a game outside the conference counts overall and not in the conference", () => {
	assert.deepStrictEqual(of(0), {
		ctid: 0,
		won: 2,
		lost: 1,
		confWon: 1,
		confLost: 1,
		pf: 73,
		pa: 34,
	});
	assert.strictEqual(of(3).confWon + of(3).confLost, 0);
});

test("a division is ordered by conference record, then by the game between the tied teams", () => {
	const games = [
		game(0, 1, [28, 14]),
		game(0, 2, [10, 17]),
		game(1, 2, [21, 20]),
		game(1, 3, [30, 0]),
		game(0, 3, [30, 0]),
	];
	const order = divisionOrder(TEAMS, buildStandings(TEAMS, games), games);
	assert.deepStrictEqual(order.get(divisionKey(TEAMS[0]!)), [0, 1, 2]);
	assert.deepStrictEqual(order.get(divisionKey(TEAMS[3]!)), [3]);
});

test("three teams that beat each other are ordered by overall record and then by points", () => {
	const order = divisionOrder(TEAMS, buildStandings(TEAMS, GAMES), GAMES);
	assert.deepStrictEqual(order.get(divisionKey(TEAMS[0]!)), [0, 2, 1]);
});

test("stored standings list a division in the order that picks its title game", () => {
	const REGULAR_WEEKS = 1;
	// Teams 0 and 1 have the same conference record, 1 beat 0, and 0 has more wins overall
	const games = [
		game(1, 0, [20, 10]),
		game(0, 2, [30, 3]),
		game(0, 2, [30, 3]),
		game(1, 2, [14, 7]),
		game(2, 1, [14, 7]),
		game(0, 3, [28, 0], false),
		game(0, 3, [28, 0], false),
	];
	const rows = standingsInOrder(TEAMS, games, REGULAR_WEEKS);
	assert.lengthOf(rows, TEAMS.length);
	const east = rows.filter((row) => row.ctid !== 3).map((row) => row.ctid);
	assert.strictEqual(east.indexOf(1) < east.indexOf(0), true);
});

test("a postseason loss does not move a division that the regular season decided", () => {
	const REGULAR_WEEKS = 1;
	const title: PlayedGame = {
		week: 2,
		home: 0,
		away: 3,
		score: [0, 40],
		conference: true,
	};
	const before = standingsInOrder(TEAMS, GAMES, REGULAR_WEEKS);
	const after = standingsInOrder(TEAMS, [...GAMES, title], REGULAR_WEEKS);
	assert.deepStrictEqual(
		after.map((row) => row.ctid),
		before.map((row) => row.ctid),
	);
	const loser = after.find((row) => row.ctid === 0)!;
	assert.strictEqual(
		loser.lost,
		before.find((row) => row.ctid === 0)!.lost + 1,
	);
});
