import { assert, test } from "vitest";
import { POSITIONS, getPositionConfig } from "@fne/football";
import type { CollegeRoster } from "@fne/college";
import type { SeasonFacts } from "../../core/college/io/facts.ts";
import {
	collegeGames,
	collegePool,
	getCollegePerformance,
	pidsAt,
	type CollegeGame,
} from "./collegePerformance.ts";
const QB = getPositionConfig("QB")!;
const SEASON = 2031;
const ME = { pid: 1, name: "Me Myself", ctid: 5 };

const passer = (pss: number, yds: number) => ({
	gp: 10,
	gs: 10,
	advGp: 10,
	pss,
	pssYds: yds,
	pssCmp: pss / 2,
});

const factsOf = (
	players: [number, number, Record<string, number>][],
): SeasonFacts => ({
	season: SEASON,
	week: 10,
	games: [],
	teams: new Map<number, Record<string, number>>([
		[5, { pss: 500, tgt: 40 }],
		[6, { pss: 900 }],
	]),
	players: new Map(players.map(([pid, ctid, stats]) => [pid, { ctid, stats }])),
});

const FACTS = factsOf([
	[1, 5, passer(290, 2600)],
	[2, 6, passer(300, 2400)],
	[3, 6, passer(280, 2800)],
	[4, 6, { gp: 3, gs: 0 }],
	[9, 6, passer(300, 2000)],
]);

const rosterOf = (rows: [number, string][]): CollegeRoster => ({
	season: SEASON,
	pid: Int32Array.from(rows.map(([pid]) => pid)),
	ctid: Uint8Array.from(rows.map(() => 0)),
	pos: Uint8Array.from(rows.map(([, pos]) => POSITIONS.indexOf(pos as never))),
	depth: Uint8Array.from(rows.map(() => 0)),
	classYear: Uint8Array.from(rows.map(() => 1)),
	redshirt: Uint8Array.from(rows.map(() => 0)),
});

test("the players of a position are the roster's pids with that position", () => {
	const roster = rosterOf([
		[1, "QB"],
		[2, "QB"],
		[7, "WR"],
		[3, "QB"],
	]);
	assert.deepStrictEqual(pidsAt(roster, "QB"), [1, 2, 3]);
	assert.deepStrictEqual(pidsAt(roster, "WR"), [7]);
	assert.deepStrictEqual(pidsAt(undefined, "QB"), []);
});

test("the pool is the players at the position who played, with the sums of their own program as context", () => {
	const pool = collegePool(QB, ME, [1, 2, 3, 4], FACTS);
	assert.deepStrictEqual(
		pool.qualified.map((e) => e.pid).toSorted(),
		[1, 2, 3],
	);
	assert.strictEqual(pool.league.pss, 870);
	assert.strictEqual(pool.subject.context.team.pss, 500);
	assert.strictEqual(pool.subject.context.team.tgt, 40);
	const other = pool.qualified.find((e) => e.pid === 2)!;
	assert.strictEqual(other.context.team.pss, 900);
	assert.isFalse(other.mine);
	assert.isUndefined(other.salary);
});

test("a player who did not play is the subject with empty totals and out of the pool", () => {
	const bench = { pid: 50, name: "Bench", ctid: 5 };
	const pool = collegePool(QB, bench, [2, 3], FACTS);
	assert.strictEqual(pool.subject.volume, 0);
	assert.strictEqual(pool.subject.name, "Bench");
	assert.isFalse(pool.qualified.some((e) => e.pid === 50));
});

const GAMES: CollegeGame[] = [
	{
		week: 1,
		opp: "AAA",
		home: true,
		pts: 28,
		oppPts: 14,
		stats: { pss: 20, pssCmp: 15, pssYds: 210, pssTD: 2 },
	},
	{ week: 2, opp: "BBB", home: false, pts: 10, oppPts: 10, stats: undefined },
	{
		week: 3,
		opp: "CCC",
		home: false,
		pts: 3,
		oppPts: 17,
		stats: { pss: 30, pssCmp: 12, pssYds: 150, pssInt: 2 },
	},
];

test("the games are the ones he played, with the pro's result text and the position's game metric", () => {
	const context = { team: {}, league: {} };
	const games = collegeGames(QB, GAMES, context, 80)!;
	assert.deepStrictEqual(
		games.rows.map((row) => [row.week, row.opp, row.home, row.result]),
		[
			[1, "AAA", true, "W 28-14"],
			[3, "CCC", false, "L 3-17"],
		],
	);
	assert.strictEqual(games.reference, 80);
	assert.strictEqual(games.metric.key, QB.game.key);
	assert.lengthOf(games.columns, QB.log.length);
	assert.lengthOf(games.rows[0]!.cells, QB.log.length);
	assert.isAbove(games.rows[0]!.value, games.rows[1]!.value);
	assert.lengthOf(new Set(games.rows.map((row) => row.gid)), 2);
});

test("no game played means no games block", () => {
	assert.isUndefined(
		collegeGames(QB, [GAMES[1]!], { team: {}, league: {} }, 0),
	);
});

const base = {
	pos: "QB",
	subject: ME,
	abbrev: "TST",
	season: SEASON,
	facts: FACTS,
	pids: [1, 2, 3],
	games: GAMES,
};

test("the performance of a college quarterback has his program, his games and no market or approximate value", async () => {
	const performance = (await getCollegePerformance({
		...base,
		names: () => Promise.resolve(new Map()),
	}))!;
	assert.strictEqual(performance.team, "TST");
	assert.strictEqual(performance.season, SEASON);
	assert.strictEqual(performance.gp, 10);
	assert.isTrue(performance.qualified);
	assert.isUndefined(performance.market);
	assert.lengthOf(performance.games!.rows, 2);
	assert.notInclude(
		performance.seasonLine.map((cell) => cell.label),
		"Approx. value",
	);
});

test("names are asked only for a scatter, and only for the other qualified players", async () => {
	const asked: number[][] = [];
	const performance = (await getCollegePerformance({
		...base,
		names: (pids) => {
			asked.push([...pids]);
			return Promise.resolve(
				new Map(pids.map((pid) => [pid, `Player ${pid}`])),
			);
		},
	}))!;
	assert.deepStrictEqual(asked, [[2, 3]]);
	assert.strictEqual(performance.lead!.kind, "scatter");
	if (performance.lead!.kind === "scatter") {
		assert.deepStrictEqual(
			performance.lead!.points.map((point) => point.name).toSorted(),
			["Me Myself", "Player 2", "Player 3"],
		);
	}
});

test("a position the pro page has no config for, or a program that played no game, has no performance", async () => {
	const names = () => Promise.resolve(new Map<number, string>());
	assert.isUndefined(
		await getCollegePerformance({ ...base, pos: "KR", names }),
	);
	assert.isUndefined(
		await getCollegePerformance({ ...base, games: [], names }),
	);
});
