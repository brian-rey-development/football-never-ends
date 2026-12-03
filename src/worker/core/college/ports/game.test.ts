import { assert, beforeAll, test } from "vitest";
import { engineTeamFromProRoster } from "../../../../test/collegeFixtures.ts";
import { withSeededRandom } from "../../../../test/helpers.ts";
import g from "../../../util/g.ts";
import { genLeague } from "../../../../test/engine/calibrationLeague.ts";
import type { TeamGameSim } from "@fne/football/sim";
import { type GameResult } from "@fne/college";
import { playGame } from "./game.ts";

const SEASON = 2031;
const SEED = 77;
const PRO_SEED = 5;
const GAMES = 40;

let home: TeamGameSim;
let away: TeamGameSim;
let fresh: TeamGameSim[];

const sumOf = (result: GameResult, ctid: number, key: string) =>
	result.lines
		.filter((line) => line.ctid === ctid)
		.reduce((sum, line) => sum + (line.stats[key] ?? 0), 0);

beforeAll(async () => {
	await genLeague();
	home = await engineTeamFromProRoster(0);
	away = await engineTeamFromProRoster(1);
	fresh = structuredClone([home, away]);
});

test("the same teams and seed give the same game, and another seed another", () => {
	const first = playGame(home, away, SEASON, SEED);
	assert.deepStrictEqual(playGame(home, away, SEASON, SEED), first);
	assert.notDeepEqual(playGame(home, away, SEASON, SEED + 1), first);
});

test("the result names both programs and has a score", () => {
	const result = playGame(home, away, SEASON, SEED);
	assert.strictEqual(result.home, home.id);
	assert.strictEqual(result.away, away.id);
	assert.isAbove(result.score[0] + result.score[1], 0);
});

test("stat lines hold only what happened, under the pro stat keys", () => {
	const result = playGame(home, away, SEASON, SEED);
	assert.isAbove(result.lines.length, 40);
	for (const line of result.lines) {
		assert.include([home.id, away.id], line.ctid);
		const values = Object.values(line.stats);
		assert.isAbove(values.length, 0);
		assert.isTrue(
			values.every((value) => typeof value === "number" && value !== 0),
		);
	}
	assert.isAbove(sumOf(result, home.id, "pssYds"), 0);
});

test("every passing yard is somebody's receiving yard", () => {
	for (let seed = 1; seed <= GAMES; seed++) {
		const result = playGame(home, away, SEASON, seed);
		for (const ctid of [home.id, away.id]) {
			assert.strictEqual(
				sumOf(result, ctid, "pssYds"),
				sumOf(result, ctid, "recYds"),
			);
		}
	}
});

test("both teams are as new after a game, apart from players who were hurt", () => {
	const hurt = new Set<number>();
	for (let seed = 1; seed <= GAMES; seed++) {
		playGame(home, away, SEASON, seed).injured.forEach((pid) => hurt.add(pid));
	}
	assert.isAbove(hurt.size, 0);
	assert.deepEqual(structuredClone([home, away]), fresh);
});

test("the user's pro rule changes do not reach a college game", () => {
	const before = playGame(home, away, SEASON, SEED);
	g.setWithoutSavingToDB("pace", 2);
	g.setWithoutSavingToDB("passFactor", 3);
	g.setWithoutSavingToDB("quarterLength", 5);
	try {
		assert.deepStrictEqual(playGame(home, away, SEASON, SEED), before);
		assert.strictEqual(g.get("pace"), 2);
	} finally {
		g.setWithoutSavingToDB("pace", 1);
		g.setWithoutSavingToDB("passFactor", 1);
		g.setWithoutSavingToDB("quarterLength", 15);
	}
});

test("the pro random stream does not move", async () => {
	const withGame = await withSeededRandom(PRO_SEED, () => {
		playGame(home, away, SEASON, SEED);
		return Math.random();
	});
	const without = await withSeededRandom(PRO_SEED, () => Math.random());
	assert.strictEqual(withGame, without);
});

test("a game at a neutral site is another game, and is itself repeatable", () => {
	const neutral = playGame(home, away, SEASON, SEED, { neutralSite: true });
	assert.deepStrictEqual(
		playGame(home, away, SEASON, SEED, { neutralSite: true }),
		neutral,
	);
	assert.notDeepEqual(neutral, playGame(home, away, SEASON, SEED));
});
