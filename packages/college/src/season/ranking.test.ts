import { assert, test } from "vitest";
import type { CollegeTeam } from "../types.ts";
import { crownChampion, rankTeams, rateTeams } from "./ranking.ts";
import type { PlayedGame } from "./standings.ts";

const team = (ctid: number, prestige = 50) =>
	({ ctid, prestige, conference: "ACC", division: "East" }) as CollegeTeam;

const game = (
	week: number,
	home: number,
	away: number,
	score: [number, number],
): PlayedGame => ({ week, home, away, score, conference: true, neutral: true });

const order = (teams: CollegeTeam[], games: PlayedGame[]) =>
	rankTeams(teams, games, 1, teams.length).teams.map((t) => t.ctid);

test("with no games the ranking follows prestige", () => {
	const teams = [team(0, 40), team(1, 90), team(2, 65)];
	assert.deepStrictEqual(order(teams, []), [1, 2, 0]);
});

test("results outweigh prestige as games are played", () => {
	const teams = [team(0, 90), team(1, 40)];
	const games = [1, 2, 3, 4].map((week) => game(week, 1, 0, [31, 10]));
	assert.deepStrictEqual(order(teams, games), [1, 0]);
});

test("an unbeaten team with a hard schedule ranks above one with an easy schedule", () => {
	const teams = [0, 1, 2, 3, 4, 5].map((ctid) => team(ctid));
	const games = [
		// 2 is strong (it beats 4 and 5 easily) and 3 is weak (it loses to them)
		game(1, 2, 4, [35, 7]),
		game(1, 2, 5, [35, 7]),
		game(1, 4, 3, [35, 7]),
		game(1, 5, 3, [35, 7]),
		game(2, 0, 2, [24, 17]),
		game(2, 1, 3, [24, 17]),
	];
	const rated = rateTeams(teams, games);
	assert.isAbove(rated.get(0)!, rated.get(1)!);
});

test("a margin above the cap counts as the cap", () => {
	const teams = [team(0), team(1)];
	const close = rateTeams(teams, [game(1, 0, 1, [45, 0])]);
	const rout = rateTeams(teams, [game(1, 0, 1, [77, 0])]);
	assert.deepStrictEqual(rout, close);
});

test("a narrow win is worth more than a narrow loss by more than the points", () => {
	const teams = [team(0), team(1), team(2)];
	const won = rateTeams(teams, [game(1, 0, 2, [21, 20])]).get(0)!;
	const lost = rateTeams(teams, [game(1, 0, 2, [20, 21])]).get(0)!;
	assert.isAbove(won - lost, 2);
});

test("the home team's edge is taken out of its result", () => {
	const teams = [team(0), team(1)];
	const atHome = { ...game(1, 0, 1, [27, 20]), neutral: false };
	const neutral = game(1, 0, 1, [27, 20]);
	assert.isBelow(
		rateTeams(teams, [atHome]).get(0)!,
		rateTeams(teams, [neutral]).get(0)!,
	);
});

test("the same games in another order give the same ratings", () => {
	const teams = [0, 1, 2, 3].map((ctid) => team(ctid, 40 + 10 * ctid));
	const games = [
		game(1, 0, 1, [14, 10]),
		game(1, 2, 3, [31, 28]),
		game(2, 0, 2, [7, 24]),
		game(2, 1, 3, [20, 17]),
	];
	assert.deepStrictEqual(
		rateTeams(teams, [...games].reverse()),
		rateTeams(teams, games),
	);
});

test("a ranking holds the asked number of teams, best first, with the week", () => {
	const teams = [0, 1, 2, 3].map((ctid) => team(ctid, 40 + 10 * ctid));
	const ranking = rankTeams(teams, [], 7, 3);
	assert.strictEqual(ranking.week, 7);
	assert.deepStrictEqual(
		ranking.teams.map((t) => t.ctid),
		[3, 2, 1],
	);
});

test("the champion leads the final ranking, and the others keep their order", () => {
	const ranking = {
		week: 18,
		teams: [
			{ ctid: 4, rating: 30 },
			{ ctid: 7, rating: 28 },
			{ ctid: 2, rating: 25 },
		],
	};
	assert.deepStrictEqual(
		crownChampion(ranking, 7).teams.map((team) => team.ctid),
		[7, 4, 2],
	);
	assert.strictEqual(crownChampion(ranking, 4), ranking);
	assert.strictEqual(crownChampion(ranking, undefined), ranking);
	assert.strictEqual(crownChampion(ranking, 99), ranking);
});

test("the ratings come back in the order of the teams given, whatever their numbers", () => {
	const teams = [team(5), team(1), team(3)];
	assert.deepStrictEqual(
		[...rateTeams(teams, [game(1, 5, 1, [21, 14])]).keys()],
		[5, 1, 3],
	);
});
