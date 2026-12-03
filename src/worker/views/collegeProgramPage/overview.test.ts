import { assert, describe, test } from "vitest";
import { shapeLeaders } from "./leaders.ts";
import { shapeMargins } from "./margins.ts";
import { shapeHistory, HISTORY_LINES } from "./page.ts";
import {
	lineOf,
	teamOf,
	gameOf,
	factsOf,
} from "../../../test/fixtures/college.ts";
import { AAA, TEAMS } from "./fixtures.ts";

describe("scoring margin", () => {
	const facts = factsOf([
		gameOf(1, 0, 1, 30, 10),
		gameOf(2, 2, 0, 24, 17, { conference: true }),
		gameOf(3, 0, 3, 3, 10, { neutral: true }),
		gameOf(3, 1, 2, 7, 7),
	]);

	test("it is one bar per game in order, positive for a win and negative for a loss", () => {
		const bars = shapeMargins(AAA, TEAMS, facts);
		assert.deepStrictEqual(
			bars.map((bar) => [bar.week, bar.opponent, bar.margin, bar.won]),
			[
				[1, "BBB", 20, true],
				[2, "CCC", -7, false],
				[3, "DDD", -7, false],
			],
		);
	});

	test("there are no bars without games", () => {
		assert.deepStrictEqual(shapeMargins(AAA, TEAMS, factsOf([])), []);
		assert.deepStrictEqual(shapeMargins(AAA, TEAMS, undefined), []);
	});
});

describe("team leaders", () => {
	const mine = (stats: Record<string, number>) => ({ ctid: 0, stats });
	const facts = factsOf([gameOf(1, 0, 1, 30, 10)], {
		players: new Map([
			[1, mine({ pssYds: 4645, pssTD: 53, pssInt: 8 })],
			[2, mine({ pssYds: 300, pssTD: 2, pssInt: 1 })],
			[3, mine({ rus: 209, rusYds: 997, rusTD: 8 })],
			[4, mine({ rec: 81, recYds: 1105, recTD: 12 })],
			[5, mine({ defTckSolo: 100, defTckAst: 29, defTckLoss: 19, defSk: 2 })],
			[6, mine({ defTckSolo: 40, defTckAst: 14, defSk: 9.5 })],
			[7, mine({ defTckSolo: 53, defInt: 4, defPssDef: 10 })],
			[8, { ctid: 1, stats: { pssYds: 9999 } }],
		]),
	});
	const names = new Map([
		[1, "Zach Banks"],
		[3, "Aiden Banks"],
		[4, "Tre Harrison"],
		[5, "Keon Scott"],
		[6, "Keon Baker"],
	]);

	test("each category lists its best player of the program with a stat line", () => {
		const rows = shapeLeaders(AAA, facts, names);
		assert.deepStrictEqual(
			rows.map((row) => row.category),
			["Passing", "Rushing", "Receiving", "Tackles", "Sacks", "Interceptions"],
		);
		const passing = rows[0]!.leader!;
		assert.strictEqual(passing.pid, 1);
		assert.strictEqual(passing.name, "Zach Banks");
		assert.deepStrictEqual(passing.line, [
			{ value: "4,645", unit: "yds" },
			{ value: "53", unit: "TD" },
			{ value: "8", unit: "int" },
		]);
	});

	test("tackles add solo and assisted ones and sacks keep the half sack", () => {
		const rows = shapeLeaders(AAA, facts, names);
		assert.strictEqual(rows[3]!.leader!.name, "Keon Scott");
		assert.deepStrictEqual(rows[3]!.leader!.line[0], {
			value: "129",
			unit: "tkl",
		});
		assert.strictEqual(rows[4]!.leader!.name, "Keon Baker");
		assert.deepStrictEqual(rows[4]!.leader!.line[1], {
			value: "9.5",
			unit: "sacks",
		});
	});

	test("a player without a known name is a former player, and other programs are left out", () => {
		const rows = shapeLeaders(AAA, facts, names);
		assert.strictEqual(rows[5]!.leader!.name, "Former player");
		assert.strictEqual(rows[0]!.leader!.pid, 1);
	});

	test("the passer, rusher and receiver carry their EPA figure labelled by the plays it counts", () => {
		const tracked = factsOf([gameOf(1, 0, 1, 30, 10)], {
			players: new Map([
				[1, mine({ pssYds: 4645, drb: 500, drbEpa: 100 })],
				[3, mine({ rusYds: 997, rusPly: 200, rusEpa: -20 })],
				[4, mine({ recYds: 1105, tgtTrk: 100, tgtEpa: 15 })],
				[5, mine({ defTckSolo: 100, drb: 500, drbEpa: 100 })],
			]),
		});
		const rows = shapeLeaders(AAA, tracked, names);
		assert.deepStrictEqual(rows[0]!.leader!.advanced, {
			value: "0.20",
			unit: "per dropback",
		});
		assert.deepStrictEqual(rows[1]!.leader!.advanced, {
			value: "-0.10",
			unit: "per carry",
		});
		assert.deepStrictEqual(rows[2]!.leader!.advanced, {
			value: "0.15",
			unit: "per target",
		});
		assert.isTrue(rows.slice(3).every((row) => !row.leader?.advanced));
	});

	test("a leader whose plays were not tracked has no EPA figure", () => {
		const rows = shapeLeaders(AAA, facts, names);
		assert.isUndefined(rows[0]!.leader!.advanced);
	});

	test("a category nobody has a figure in has no leader", () => {
		const rows = shapeLeaders(AAA, factsOf([gameOf(1, 0, 1, 3, 0)]), names);
		assert.isTrue(rows.every((row) => row.leader === undefined));
		assert.lengthOf(shapeLeaders(AAA, undefined, names), 6);
	});
});

describe("history", () => {
	test("it lists the last ten seasons, most recent first", () => {
		const history = Array.from({ length: 12 }, (_, i) =>
			lineOf(2015 + i, 6 + (i % 5), 6 - (i % 5), { rank: i + 1 }),
		);
		const rows = shapeHistory(teamOf(0, "AAA", { history }));
		assert.lengthOf(rows, HISTORY_LINES);
		assert.strictEqual(rows[0]!.season, 2026);
		assert.strictEqual(rows.at(-1)!.season, 2017);
	});

	test("a line has the record, the conference record, the final rank, the coach and the title", () => {
		const [row] = shapeHistory(
			teamOf(0, "AAA", {
				history: [
					lineOf(2026, 12, 1, {
						confWon: 8,
						confLost: 1,
						rank: 3,
						coach: "Jo Smith",
						title: "national",
					}),
				],
			}),
		);
		assert.deepStrictEqual(row, {
			season: 2026,
			won: 12,
			lost: 1,
			confWon: 8,
			confLost: 1,
			rank: 3,
			coach: "Jo Smith",
			title: "national",
		});
	});
});
