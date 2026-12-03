import { assert, describe, test } from "vitest";
import {
	toGameTuples,
	toPlayerTables,
	toStatsPlayers,
	type StatRow,
	type StatsPlayer,
} from "./scorecardData.ts";

const stat = (season: number, over: Partial<StatRow> = {}): StatRow => ({
	season,
	playoffs: false,
	gp: 0,
	gs: 0,
	pss: 0,
	pssCmp: 0,
	pssYds: 0,
	pssTD: 0,
	rus: 0,
	rusYds: 0,
	recYds: 0,
	defSk: 0,
	...over,
});

const player = (pid: number, over: Partial<StatsPlayer> = {}): StatsPlayer => ({
	pid,
	born: { year: 1990 },
	draft: { year: 2012, round: 2 },
	ratings: [{ season: 2016, pos: "QB" }],
	stats: [],
	...over,
});

describe("toPlayerTables", () => {
	test("sums a season over two teams and leaves the playoffs out", () => {
		const traded = player(1, {
			stats: [
				stat(2016, { gp: 8, gs: 8, pss: 250, pssYds: 1800 }),
				stat(2016, { gp: 9, gs: 7, pss: 280, pssYds: 2100 }),
				stat(2016, { playoffs: true, gp: 2, gs: 2, pss: 70, pssYds: 500 }),
			],
		});
		const tables = toPlayerTables([traded], [2016]);
		assert.deepEqual(tables.playerSeasons, [[1, 2016, "QB", 17, 15]]);
		assert.deepEqual(tables.statLines, [
			[1, 2016, 530, 0, 3900, 0, 0, 0, 0, 0],
		]);
		assert.deepEqual(tables.players, [[1, 1990, 2012, 2, "QB"]]);
	});

	test("a backup has a season row but no stat line", () => {
		const backup = player(2, { stats: [stat(2016, { gp: 3, pss: 12 })] });
		const tables = toPlayerTables([backup], [2016]);
		assert.lengthOf(tables.playerSeasons, 1);
		assert.lengthOf(tables.statLines, 0);
	});

	test("keeps a pick drafted in the window who never played, drops other idle players", () => {
		const bust = player(3, { draft: { year: 2016, round: 5 } });
		const idle = player(4, { stats: [stat(2016, { gp: 0 })] });
		const undrafted = player(5, { draft: { year: 2016, round: 0 } });
		const tables = toPlayerTables([bust, idle, undrafted], [2016, 2017]);
		assert.deepEqual(
			tables.players.map((p) => p[0]),
			[3],
		);
	});

	test("ignores seasons outside the window", () => {
		const veteran = player(6, {
			stats: [stat(2015, { gp: 16 }), stat(2016, { gp: 17 })],
		});
		assert.deepEqual(
			toPlayerTables([veteran], [2016]).playerSeasons.map((row) => row[1]),
			[2016],
		);
	});
});

describe("toStatsPlayers", () => {
	const stored = (stats: unknown[]) => [{ ...player(7), stats }];

	test("reads the stat rows of the league, with zero for a stat a row lacks", () => {
		const [read] = toStatsPlayers(
			stored([{ season: 2016, playoffs: false, gp: 17, pssYds: 4000, tid: 3 }]),
		);
		assert.deepEqual(read?.stats, [stat(2016, { gp: 17, pssYds: 4000 })]);
	});

	test("a row without a season is an error and not a silent zero", () => {
		assert.throws(() => toStatsPlayers(stored([{ gp: 17 }])), /season/);
		assert.throws(() => toStatsPlayers(stored(["x"])), /not an object/);
	});
});

describe("toGameTuples", () => {
	const side = (tid: number, pts: number, ovr: number) => ({ tid, pts, ovr });

	test("orders by game id and puts the home team first", () => {
		const tuples = toGameTuples([
			{
				gid: 9,
				season: 2016,
				playoffs: true,
				teams: [side(1, 20, 60), side(2, 17, 55)],
			},
			{ gid: 3, season: 2016, teams: [side(4, 10, 40), side(5, 13, 45)] },
		]);
		assert.deepEqual(tuples, [
			[2016, 0, 4, 5, 10, 13, 40, 45],
			[2016, 1, 1, 2, 20, 17, 60, 55],
		]);
	});

	test("drops the all star game", () => {
		const allStar = {
			gid: 1,
			season: 2016,
			playoffs: true,
			teams: [side(-1, 17, 80), side(-2, 24, 80)],
		};
		assert.lengthOf(toGameTuples([allStar]), 0);
	});
});
