import { assert, beforeAll, describe, test } from "vitest";
import type { BoardPlace } from "../../core/college/io/projection.ts";
import g from "../../util/g.ts";
import { shapeProspects, shapeRoster } from "./roster.ts";
import {
	COLLEGE_SEASON,
	gameOf,
	factsOf,
} from "../../../test/fixtures/college.ts";
import { SENIOR, AAA, TEAMS, bio, seasonRow, rosterOf } from "./fixtures.ts";

// Roster rows carry jersey numbers, which read the league setting and fall back to the defaults when it is unset
beforeAll(() => {
	g.setWithoutSavingToDB("jerseyNumbers", undefined);
});

describe("roster", () => {
	const record = rosterOf([
		[11, 0, "WR", 3, SENIOR, 0],
		[10, 0, "QB", 0, 3, 1],
		[12, 1, "QB", 0, 1, 0],
		[13, 0, "QB", 1, 1, 0],
	]);
	const career = (rest: Record<string, unknown>) => ({
		...bio(0).collegeCareer!,
		...rest,
	});
	const bios = [
		bio(10, {
			collegeCareer: career({
				stars: 3,
				redshirted: true,
				awards: [
					{ season: 2025, type: "All-Conference First Team" },
					{ season: 2026, type: "Best Quarterback" },
				],
			}),
		}),
		bio(11),
		bio(13, { born: { year: 2007, loc: "" } }),
	];

	test("it lists the players of the program in position order with the depth chart place", () => {
		const { rows } = shapeRoster(AAA, record, bios, undefined);
		assert.deepStrictEqual(
			rows.map((row) => [row.pid, row.pos, row.depth, row.starter]),
			[
				[10, "QB", 0, true],
				[13, "QB", 1, false],
				[11, "WR", 3, false],
			],
		);
	});

	test("a player on the board of the coming draft carries his standing and his place", () => {
		const places = new Map<number, BoardPlace>([
			[11, { standing: "final", rank: 40 }],
			[10, { standing: "return" }],
		]);
		const { rows } = shapeRoster(AAA, record, bios, undefined, places);
		assert.deepStrictEqual(
			rows.map((row) => [row.pid, row.draft]),
			[
				[10, { standing: "return" }],
				[13, undefined],
				[11, { standing: "final", rank: 40 }],
			],
		);
	});

	test("the draft prospects of a program are its ranked players, best place first, with a round", () => {
		g.setWithoutSavingToDB("numActiveTeams", 32);
		const places = new Map<number, BoardPlace>([
			[11, { standing: "final", rank: 40 }],
			[13, { standing: "declare", rank: 7 }],
			[10, { standing: "return" }],
		]);
		const { rows } = shapeRoster(AAA, record, bios, undefined, places);
		assert.deepStrictEqual(
			shapeProspects(rows).map((row) => [
				row.pid,
				row.rank,
				row.standing,
				row.round,
			]),
			[
				[13, 7, "declare", "Round 1"],
				[11, 40, "final", "Round 1–2"],
			],
		);
	});

	test("a draft prospect carries the role the scouts gave the player, and none when they gave none", () => {
		g.setWithoutSavingToDB("numActiveTeams", 32);
		const places = new Map<number, BoardPlace>([
			[11, { standing: "final", rank: 40 }],
			[13, { standing: "declare", rank: 7 }],
		]);
		const { rows } = shapeRoster(AAA, record, bios, undefined, places);
		const role = {
			likely: "solid",
			best: "highEnd",
			worst: "marginal",
		} as const;
		const roles = new Map([[13, role]]);
		assert.deepStrictEqual(
			shapeProspects(rows, roles).map((row) => [row.pid, row.role]),
			[
				[13, role],
				[11, undefined],
			],
		);
		assert.isUndefined(shapeProspects(rows)[0]!.role);
	});

	test("a wide receiver in the fourth slot is not a starter and one in the third is", () => {
		const third = rosterOf([[11, 0, "WR", 2, 2, 0]]);
		assert.isTrue(shapeRoster(AAA, third, bios, undefined).rows[0]!.starter);
	});

	test("the class names the year and a redshirt carries RS", () => {
		const { rows } = shapeRoster(AAA, record, bios, undefined);
		assert.strictEqual(rows[0]!.classLabel, "RS Sophomore");
		assert.strictEqual(rows[1]!.classLabel, "Freshman");
		assert.strictEqual(rows[2]!.classLabel, "Senior");
		assert.strictEqual(rows[2]!.classYear, SENIOR);
	});

	test("an arrival of the season shown names the program he left, one who arrived earlier does not", () => {
		const moved = (season: number) =>
			bio(10, {
				collegeCareer: career({
					transfers: [{ season, fromCtid: 1, toCtid: 0 }],
				}),
			});
		const arrival = shapeRoster(
			AAA,
			record,
			[moved(COLLEGE_SEASON)],
			undefined,
			undefined,
			TEAMS,
		);
		const earlier = shapeRoster(
			AAA,
			record,
			[moved(COLLEGE_SEASON - 1)],
			undefined,
			undefined,
			TEAMS,
		);
		assert.strictEqual(arrival.rows[0]!.transferredFrom, "BBB");
		assert.isUndefined(earlier.rows[0]!.transferredFrom);
	});

	test("only the latest of two transfers counts and a player who never moved has none", () => {
		const twice = bio(10, {
			collegeCareer: career({
				transfers: [
					{ season: 2025, fromCtid: 2, toCtid: 1 },
					{ season: COLLEGE_SEASON, fromCtid: 1, toCtid: 0 },
				],
			}),
		});
		const { rows } = shapeRoster(
			AAA,
			record,
			[twice, bio(13)],
			undefined,
			undefined,
			TEAMS,
		);
		assert.strictEqual(rows[0]!.transferredFrom, "BBB");
		assert.isUndefined(rows[1]!.transferredFrom);
	});

	test("a player who has since moved on still shows how he arrived on the roster of that season", () => {
		const movedOn = bio(10, {
			collegeCareer: career({
				transfers: [
					{ season: COLLEGE_SEASON, fromCtid: 1, toCtid: 0 },
					{ season: COLLEGE_SEASON + 1, fromCtid: 0, toCtid: 2 },
				],
			}),
		});
		const { rows } = shapeRoster(
			AAA,
			record,
			[movedOn],
			undefined,
			undefined,
			TEAMS,
		);
		assert.strictEqual(rows[0]!.transferredFrom, "BBB");
	});

	test("a transfer from a program that is not in the league names no one", () => {
		const lost = bio(10, {
			collegeCareer: career({
				transfers: [{ season: COLLEGE_SEASON, fromCtid: 99, toCtid: 0 }],
			}),
		});
		const { rows } = shapeRoster(
			AAA,
			record,
			[lost],
			undefined,
			undefined,
			TEAMS,
		);
		assert.isUndefined(rows[0]!.transferredFrom);
	});

	test("it carries the age, the height, the weight and the recruit stars", () => {
		const { rows } = shapeRoster(AAA, record, bios, undefined);
		assert.deepStrictEqual(
			[rows[0]!.age, rows[0]!.hgt, rows[0]!.weight, rows[0]!.stars],
			[COLLEGE_SEASON - 2005, 76, 215, 3],
		);
		assert.strictEqual(rows[1]!.age, COLLEGE_SEASON - 2007);
	});

	test("awards are a list of what he won and when, most recent first", () => {
		const { rows } = shapeRoster(AAA, record, bios, undefined);
		assert.deepStrictEqual(rows[0]!.awards, [
			"Best Quarterback 2026",
			"All-Conference First Team 2025",
		]);
		assert.deepStrictEqual(rows[1]!.awards, []);
	});

	test("the stat line is the most recent season from the season facts", () => {
		const facts = factsOf([gameOf(1, 0, 1, 30, 10)], {
			players: new Map([
				[
					10,
					{ ctid: 0, stats: { gp: 13, pssYds: 4645, pssTD: 53, pssInt: 8 } },
				],
			]),
		});
		const data = shapeRoster(AAA, record, bios, facts);
		assert.strictEqual(data.statSeason, COLLEGE_SEASON);
		assert.strictEqual(data.rows[0]!.gp, 13);
		assert.deepStrictEqual(data.rows[0]!.line, [
			{ value: "4,645", unit: "yds" },
			{ value: "53", unit: "TD" },
			{ value: "8", unit: "int" },
		]);
		assert.deepStrictEqual(data.rows[1]!.line, []);
		assert.isUndefined(data.rows[1]!.gp);
	});

	test("a kicker's line adds his field goals from every distance", () => {
		const kickers = rosterOf([[10, 0, "K", 0, 2, 0]]);
		const stats = { gp: 13, fg20: 3, fg40: 2, fga20: 3, fga40: 4, xp: 40 };
		const facts = factsOf([gameOf(1, 0, 1, 30, 10)], {
			players: new Map([[10, { ctid: 0, stats }]]),
		});
		assert.deepStrictEqual(
			shapeRoster(AAA, kickers, bios, facts).rows[0]!.line,
			[
				{ value: "5", unit: "FG" },
				{ value: "7", unit: "FGA" },
				{ value: "40", unit: "XP" },
			],
		);
	});

	test("with no week played it falls back to the last season of his career", () => {
		const withRows = bio(10, {
			collegeCareer: career({
				seasons: [
					seasonRow(2025, { gp: 12, pssYds: 3000, pssTD: 20, pssInt: 5 }),
					seasonRow(2026, { gp: 13, pssYds: 3500, pssTD: 25, pssInt: 6 }),
				],
			}),
		});
		const data = shapeRoster(AAA, record, [withRows, bio(13)], factsOf([]));
		assert.strictEqual(data.statSeason, 2026);
		assert.strictEqual(data.rows[0]!.gp, 13);
		assert.strictEqual(data.rows[0]!.line[0]!.value, "3,500");
		assert.deepStrictEqual(data.rows[1]!.line, []);
	});

	test("without facts at all it reads the career rows too", () => {
		const data = shapeRoster(AAA, record, bios, undefined);
		assert.isUndefined(data.statSeason);
		assert.deepStrictEqual(data.rows[0]!.line, []);
	});

	test("the stat line follows the position of the player", () => {
		const facts = factsOf([gameOf(1, 0, 1, 30, 10)], {
			players: new Map([
				[11, { ctid: 0, stats: { gp: 12, rec: 81, recYds: 1105, recTD: 12 } }],
			]),
		});
		const row = shapeRoster(AAA, record, bios, facts).rows[2]!;
		assert.deepStrictEqual(
			row.line.map((pair) => pair.unit),
			["rec", "yds", "TD"],
		);
		assert.strictEqual(row.group, "offense");
	});
});
