import { assert, describe, test } from "vitest";
import type { CollegeSeason, CollegeTeam } from "@fne/college";
import type { SeasonFacts } from "../../core/college/io/facts.ts";
import { shapeLeaders, shownColumns } from "./leaders.ts";

const COLUMNS = [{ label: "Yds" }, { label: "TD" }, { label: "Int" }];

test("a season whose player totals were not kept shows only the column its leader board holds", () => {
	const rows = [{ values: [5328] }, { values: [5129] }];
	assert.deepEqual(shownColumns(COLUMNS, rows), [{ label: "Yds" }]);
});

test("a season with player totals shows every column", () => {
	const rows = [{ values: [5328, 41, 9] }, { values: [5129] }];
	assert.deepEqual(shownColumns(COLUMNS, rows), COLUMNS);
});

test("a board with no leaders yet keeps its columns", () => {
	assert.deepEqual(shownColumns(COLUMNS, []), COLUMNS);
});

const SEASON = 2027;
const NO_ROSTER = undefined;

const TEAMS = [
	{
		ctid: 0,
		abbrev: "AAA",
		name: "School AAA",
		history: [],
		regime: { coach: "Owen Miller", startSeason: 2025 },
	},
] as unknown as CollegeTeam[];

const leaderDoc = (category: string, pid: number, value: number) =>
	({
		season: SEASON,
		leaders: [
			{
				category,
				players: [{ pid, name: "A Player", pos: "QB", ctid: 0, value }],
			},
		],
	}) as unknown as CollegeSeason;

const factsFor = (stats: Record<string, number>): SeasonFacts => ({
	season: SEASON,
	week: 9,
	games: [],
	teams: new Map(),
	players: new Map([[1, { ctid: 0, stats }]]),
});

const boardOf = (
	key: string,
	category: string,
	stats: Record<string, number>,
) =>
	shapeLeaders(
		TEAMS,
		leaderDoc(category, 1, 100),
		factsFor(stats),
		NO_ROSTER,
	).find((board) => board.key === key)!;

describe("advanced leader columns", () => {
	test("passing ends with EPA per dropback", () => {
		const board = boardOf("passing", "Passing Yards", {
			pssYds: 4000,
			pssTD: 30,
			drb: 400,
			drbEpa: 80,
		});
		assert.deepEqual(
			board.columns.map((column) => column.label),
			["Yds", "TD", "EPA/DB"],
		);
		assert.strictEqual(board.columns[2]!.digits, 2);
		assert.isString(board.columns[2]!.tip);
		assert.deepEqual(board.rows[0]!.values, [4000, 30, 0.2]);
	});

	test("rushing ends with EPA per carry, read from designed runs", () => {
		const board = boardOf("rushing", "Rushing Yards", {
			rusYds: 1200,
			rusTD: 10,
			rus: 240,
			rusPly: 200,
			rusEpa: -20,
		});
		assert.deepEqual(
			board.columns.map((column) => column.label),
			["Yds", "TD", "EPA/Run"],
		);
		assert.deepEqual(board.rows[0]!.values, [1200, 10, -0.1]);
	});

	test("receiving ends with EPA per target", () => {
		const board = boardOf("receiving", "Receiving Yards", {
			recYds: 900,
			recTD: 7,
			rec: 60,
			tgtTrk: 100,
			tgtEpa: 15,
		});
		assert.deepEqual(
			board.columns.map((column) => column.label),
			["Yds", "TD", "EPA/Tgt"],
		);
		assert.deepEqual(board.rows[0]!.values, [900, 7, 0.15]);
	});

	test("a leader with no tracked plays has no figure and a board of such leaders drops the column", () => {
		const board = boardOf("passing", "Passing Yards", {
			pssYds: 4000,
			pssTD: 30,
		});
		assert.deepEqual(board.rows[0]!.values, [4000, 30]);
		assert.deepEqual(
			board.columns.map((column) => column.label),
			["Yds", "TD"],
		);
	});
});
