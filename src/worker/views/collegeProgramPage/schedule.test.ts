import { assert, describe, test } from "vitest";
import type { ScheduledGame } from "@fne/college";
import { shapeSchedule } from "./schedule.ts";
import {
	seasonDocOf,
	rankingOf,
	gameOf,
	factsOf,
} from "../../../test/fixtures/college.ts";
import { AAA, TEAMS } from "./fixtures.ts";

describe("schedule", () => {
	const season = seasonDocOf({
		revealedWeek: 3,
		rankings: [rankingOf(1, [2, 1]), rankingOf(2, [3, 2])],
	});
	const facts = factsOf([
		gameOf(1, 0, 1, 30, 10, { conference: true }),
		gameOf(2, 2, 0, 24, 17),
		gameOf(3, 0, 3, 14, 7, { neutral: true, label: "Playoff Semifinal" }),
		gameOf(3, 1, 2, 7, 7),
	]);

	test("it lists every game of the program in order with where it was played", () => {
		const { games } = shapeSchedule(AAA, TEAMS, season, facts, []);
		assert.deepStrictEqual(
			games.map((row) => [row.week, row.where, row.opponent.abbrev]),
			[
				[1, "vs", "BBB"],
				[2, "at", "CCC"],
				[3, "neutral", "DDD"],
			],
		);
	});

	test("the result puts the points of the program first and the record builds up", () => {
		const { games } = shapeSchedule(AAA, TEAMS, season, facts, []);
		assert.deepStrictEqual(
			games.map((row) => [row.won, row.pts, row.oppPts, row.after]),
			[
				[true, 30, 10, { won: 1, lost: 0 }],
				[false, 17, 24, { won: 1, lost: 1 }],
				[true, 14, 7, { won: 2, lost: 1 }],
			],
		);
	});

	test("an opponent carries the rank it had before the game", () => {
		const { games } = shapeSchedule(AAA, TEAMS, season, facts, []);
		assert.isUndefined(games[0]!.opponent.rank);
		assert.strictEqual(games[1]!.opponent.rank, 1);
		assert.strictEqual(games[2]!.opponent.rank, 1);
	});

	test("a game says whether it was a conference game, a non-conference game or a postseason game", () => {
		const { games } = shapeSchedule(AAA, TEAMS, season, facts, []);
		assert.deepStrictEqual(
			games.map((row) => row.kind),
			["Conference", "Non-conference", "Playoff semifinal"],
		);
	});

	test("the games still to come are the scheduled games after the last week played", () => {
		const scheduled: ScheduledGame[] = [
			{ week: 3, home: 0, away: 3, conference: false },
			{ week: 4, home: 4, away: 0, conference: true },
			{ week: 5, home: 1, away: 2, conference: true },
			{ week: 6, home: 0, away: 2, conference: false },
		];
		const { upcoming } = shapeSchedule(AAA, TEAMS, season, facts, scheduled);
		assert.deepStrictEqual(
			upcoming.map((row) => [
				row.week,
				row.where,
				row.opponent.abbrev,
				row.kind,
			]),
			[
				[4, "at", "EEE", "Conference"],
				[6, "vs", "CCC", "Non-conference"],
			],
		);
	});

	test("with no facts nothing has been played", () => {
		const { games, upcoming } = shapeSchedule(
			AAA,
			TEAMS,
			seasonDocOf({}),
			undefined,
			[],
		);
		assert.deepStrictEqual(games, []);
		assert.deepStrictEqual(upcoming, []);
	});
});
