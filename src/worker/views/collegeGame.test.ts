import { assert, describe, test } from "vitest";
import type { CollegeSeason } from "@fne/college";
import type { FactGame, SeasonFacts } from "../core/college/io/facts.ts";
import type { StatLine } from "@fne/college";
import {
	groupPlayers,
	shapeGame,
	totalsOf,
	type BoxPlayer,
	type GameSources,
} from "./collegeGame.ts";
import { lookup } from "./collegeHub/shared.ts";
import { teamOf } from "../../test/fixtures/college.ts";

const SEASON = 2027;
const HOME = 0;
const AWAY = 1;
const WEEK = 3;

const TEAMS = [
	teamOf(HOME, "AAA", { conference: "ACC" }),
	teamOf(AWAY, "BBB", { conference: "Big Ten" }),
];

const fact = (
	week: number,
	homePts: number,
	awayPts: number,
	rest: Partial<FactGame> = {},
): FactGame => ({
	week,
	home: HOME,
	away: AWAY,
	homePts,
	awayPts,
	conference: false,
	neutral: false,
	...rest,
});

const line = (
	pid: number,
	ctid: number,
	stats: Record<string, number>,
): StatLine => ({ pid, ctid, stats });

const player = (pid: number, stats: Record<string, number>): BoxPlayer => ({
	pid,
	name: `Player ${pid}`,
	pos: "QB",
	stats,
});

const doc: CollegeSeason = {
	season: SEASON,
	offseasonStep: 0,
	nextPid: 1,
	revealedWeek: WEEK,
	rankings: [
		{
			week: WEEK - 1,
			teams: [
				{ ctid: AWAY, rating: 20 },
				{ ctid: HOME, rating: 10 },
			],
		},
	],
};

const sources = (
	game: FactGame,
	lines: StatLine[],
	games: FactGame[] = [game],
): GameSources => {
	const facts: SeasonFacts = {
		season: SEASON,
		week: WEEK,
		games,
		teams: new Map(),
		players: new Map(),
	};
	return {
		byCtid: lookup(TEAMS),
		doc,
		facts,
		game,
		lines,
		names: new Map(
			lines.map((l) => [l.pid, { name: `Player ${l.pid}`, pos: "RB" }]),
		),
	};
};

describe("grouping the lines of a team by category", () => {
	const players = [
		player(1, { pss: 30, pssCmp: 20, pssYds: 250 }),
		player(2, { rus: 12, rusYds: 80 }),
		player(3, { rus: 5, rusYds: 90, tgt: 4, rec: 3, recYds: 40 }),
		player(4, { defTckSolo: 3, defTckAst: 2 }),
		player(5, { defSk: 1 }),
		player(6, { fga30: 2, fg30: 1, xpa: 3, xp: 3 }),
		player(7, { pnt: 4, pntYds: 160 }),
		player(8, { gp: 1, gs: 1 }),
	];
	const groups = groupPlayers(players);
	const pids = (rows: BoxPlayer[]) => rows.map((p) => p.pid);

	test("each player is listed under every category the line has a stat for", () => {
		assert.deepStrictEqual(pids(groups.passing), [1]);
		assert.deepStrictEqual(pids(groups.receiving), [3]);
		assert.deepStrictEqual(pids(groups.defense), [4, 5]);
		assert.deepStrictEqual(pids(groups.kicking), [6, 7]);
	});

	test("a category lists its players by the yards they gained", () => {
		assert.deepStrictEqual(pids(groups.rushing), [3, 2]);
	});

	test("a line that only counts games is in no category", () => {
		const listed = Object.values(groups).flatMap(pids);
		assert.notInclude(listed, 8);
	});
});

describe("team totals", () => {
	test("add every stat of the lines, and only of the lines handed in", () => {
		const totals = totalsOf([
			line(1, HOME, { pssYds: 200, pssInt: 1 }),
			line(2, HOME, { pssYds: 30, rusYds: 90, fmbLost: 1 }),
		]);
		assert.deepStrictEqual(totals, {
			pssYds: 230,
			pssInt: 1,
			rusYds: 90,
			fmbLost: 1,
		});
	});
});

describe("shaping a game", () => {
	const lines = [
		line(1, HOME, { pss: 20, pssYds: 180 }),
		line(2, HOME, { rus: 10, rusYds: 60 }),
		line(3, AWAY, { rus: 20, rusYds: 120, tgt: 2, rec: 1, recYds: 15 }),
	];
	const game = shapeGame(sources(fact(WEEK, 24, 17), lines));

	test("the winner is the side with more points", () => {
		assert.strictEqual(game.winner, "home");
		assert.isUndefined(shapeGame(sources(fact(WEEK, 10, 10), lines)).winner);
		assert.strictEqual(
			shapeGame(sources(fact(WEEK, 3, 9), lines)).winner,
			"away",
		);
	});

	test("each team gets only its own lines, grouped, with their totals", () => {
		assert.deepStrictEqual(
			game.home.groups.passing.map((p) => p.pid),
			[1],
		);
		assert.deepStrictEqual(game.away.groups.passing, []);
		assert.deepStrictEqual(
			game.away.groups.rushing.map((p) => p.pid),
			[3],
		);
		assert.strictEqual(game.home.totals.pssYds, 180);
		assert.strictEqual(game.away.totals.rusYds, 120);
		assert.isUndefined(game.home.totals.recYds);
	});

	test("players carry their name and position", () => {
		assert.deepStrictEqual(
			[game.home.groups.passing[0]!.name, game.home.groups.passing[0]!.pos],
			["Player 1", "RB"],
		);
	});

	test("the rank is the one the poll gave before the week, and the record counts the game", () => {
		const earlier = fact(1, 14, 28);
		const shaped = shapeGame(
			sources(fact(WEEK, 24, 17), lines, [earlier, fact(WEEK, 24, 17)]),
		);
		assert.strictEqual(shaped.away.rank, 1);
		assert.strictEqual(shaped.home.rank, 2);
		assert.deepStrictEqual(
			[shaped.home.won, shaped.home.lost, shaped.away.won, shaped.away.lost],
			[1, 1, 1, 1],
		);
	});

	test("a conference game names the conference, and neutral and postseason are kept", () => {
		const shaped = shapeGame(
			sources(fact(WEEK, 24, 17, { conference: true, neutral: true }), lines),
		);
		assert.strictEqual(shaped.kind, "ACC");
		assert.isTrue(shaped.neutral);
		assert.strictEqual(game.kind, "Non-conference");
		const title = shapeGame(
			sources(fact(14, 24, 17, { label: "ACC Championship" }), lines),
		);
		assert.strictEqual(title.kind, "ACC championship");
		assert.strictEqual(title.section, "Conference championships");
	});
});
