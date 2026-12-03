import { assert, beforeAll, test } from "vitest";
import type { CollegeTeam } from "@fne/college";
import { resetG } from "../../../../test/helpers.ts";
import { loadNames } from "../../../util/loadNames.ts";
import { PROGRAMS } from "../../../../common/collegePrograms.ts";
import { createPrograms } from "../ports/programs.ts";
import {
	withSeededStream,
	buildSchedule,
	GAMES_PER_TEAM,
	REGULAR_WEEKS,
	type ScheduledGame,
} from "@fne/college";
import { mean } from "../../../../test/harness/stats.ts";

const SEASON = 2031;
const SEEDS = [1, 2, 3, 4, 5];
const SMALL_WORLD = 8;
const MIN_CONFERENCE_GAMES = 7;
const MAX_CONFERENCE_GAMES = 9;
const MIN_HOME = 5;
const MAX_HOME = 7;
const TOP = 25;
const MIDDLE = [40, 90] as const;

type World = { teams: CollegeTeam[]; games: ScheduledGame[] };

let worlds: World[];
let small: World;

const build = (seed: number, count = PROGRAMS.length): World =>
	withSeededStream(seed, (rng) => {
		const teams = createPrograms(
			rng,
			SEASON,
			bioInfo,
			PROGRAMS.slice(0, count),
		);
		return { teams, games: buildSchedule(rng, teams) };
	});

let bioInfo: Awaited<ReturnType<typeof loadNames>>;

const gamesOf = (world: World, ctid: number) =>
	world.games.filter((game) => game.home === ctid || game.away === ctid);

const opponent = (game: ScheduledGame, ctid: number) =>
	game.home === ctid ? game.away : game.home;

beforeAll(async () => {
	resetG();
	bioInfo = await loadNames();
	worlds = SEEDS.map((seed) => build(seed));
	small = build(1, SMALL_WORLD);
});

test("every program plays 12 games in 13 weeks, never twice in a week", () => {
	for (const world of [...worlds, small]) {
		for (const { ctid } of world.teams) {
			const weeks = gamesOf(world, ctid).map((game) => game.week);
			assert.strictEqual(weeks.length, GAMES_PER_TEAM);
			assert.strictEqual(new Set(weeks).size, GAMES_PER_TEAM);
			assert.isTrue(weeks.every((week) => week >= 1 && week <= REGULAR_WEEKS));
		}
	}
});

test("nobody plays itself, and in the full world nobody meets an opponent twice", () => {
	for (const world of worlds) {
		for (const { ctid } of world.teams) {
			const opponents = gamesOf(world, ctid).map((game) =>
				opponent(game, ctid),
			);
			assert.notInclude(opponents, ctid);
			assert.strictEqual(new Set(opponents).size, GAMES_PER_TEAM);
		}
	}
});

test("a program plays its whole division and seven to nine conference games", () => {
	for (const world of worlds) {
		const byCtid = new Map(world.teams.map((team) => [team.ctid, team]));
		for (const team of world.teams) {
			const games = gamesOf(world, team.ctid);
			const opponents = games.map((game) =>
				byCtid.get(opponent(game, team.ctid))!,
			);
			const division = world.teams.filter(
				(other) =>
					other.ctid !== team.ctid &&
					other.conference === team.conference &&
					other.division === team.division,
			);
			assert.includeMembers(opponents, division, team.name);
			const conference = opponents.filter(
				(other) => other.conference === team.conference,
			).length;
			assert.isAtLeast(conference, MIN_CONFERENCE_GAMES, team.name);
			assert.isAtMost(conference, MAX_CONFERENCE_GAMES, team.name);
			assert.strictEqual(
				games.filter((game) => game.conference).length,
				conference,
			);
		}
	}
});

test("home games are balanced", () => {
	for (const world of worlds) {
		for (const { ctid } of world.teams) {
			const home = world.games.filter((game) => game.home === ctid).length;
			assert.isAtLeast(home, MIN_HOME);
			assert.isAtMost(home, MAX_HOME);
		}
	}
});

test("strong programs schedule weaker opponents outside their conference", () => {
	const gap = worlds.map((world) => {
		const byCtid = new Map(world.teams.map((team) => [team.ctid, team]));
		const ranked = [...world.teams].sort((a, b) => b.prestige - a.prestige);
		const outside = (team: CollegeTeam) =>
			gamesOf(world, team.ctid)
				.filter((game) => !game.conference)
				.map((game) => byCtid.get(opponent(game, team.ctid))!.prestige);
		const top = ranked.slice(0, TOP).flatMap(outside);
		const middle = ranked.slice(...MIDDLE).flatMap(outside);
		return mean(middle) - mean(top);
	});
	assert.isAbove(mean(gap), 5);
});

test("a small world still gets a full schedule, with no opponent more than twice", () => {
	for (const { ctid } of small.teams) {
		const opponents = gamesOf(small, ctid).map((game) => opponent(game, ctid));
		for (const other of new Set(opponents)) {
			assert.isAtMost(opponents.filter((o) => o === other).length, 2);
		}
	}
});

test("the same seed gives the same schedule, and another seed another", () => {
	assert.deepStrictEqual(build(1).games, worlds[0]!.games);
	assert.notDeepEqual(worlds[1]!.games, worlds[0]!.games);
});
