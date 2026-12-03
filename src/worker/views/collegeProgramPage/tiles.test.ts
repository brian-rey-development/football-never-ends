import { assert, describe, test } from "vitest";
import { shapeDraftPicks, shapeTiles, yardsPerGame } from "./tiles.ts";
import {
	lineOf,
	teamOf,
	standingOf,
	seasonDocOf,
} from "../../../test/fixtures/college.ts";
import { stored } from "./fixtures.ts";

describe("tiles", () => {
	const teams = [
		teamOf(0, "AAA", {
			prestige: 80,
			history: [
				lineOf(2025, 10, 3, { title: "national" }),
				lineOf(2026, 9, 4, { title: "conference" }),
			],
		}),
		teamOf(1, "BBB", { prestige: 90 }),
		teamOf(2, "CCC", { prestige: 80 }),
		teamOf(3, "DDD", { prestige: 10 }),
	];
	const season = seasonDocOf({
		standings: [
			standingOf(0, 8, 2, 5, 1, 300, 150),
			standingOf(1, 5, 5, 3, 3, 200, 200),
		],
	});

	test("the points are per game and the allowed points go below", () => {
		const tiles = shapeTiles(teams[0]!, teams, season);
		assert.deepStrictEqual(
			[tiles.won, tiles.lost, tiles.confWon, tiles.confLost],
			[8, 2, 5, 1],
		);
		assert.strictEqual(tiles.pointsFor, 30);
		assert.strictEqual(tiles.pointsAgainst, 15);
	});

	test("a program that has played no game has no points per game", () => {
		const tiles = shapeTiles(teams[3]!, teams, season);
		assert.isUndefined(tiles.pointsFor);
		assert.isUndefined(tiles.pointsAgainst);
	});

	test("prestige comes as stars with its place among all programs, ties sharing both", () => {
		const tiles = shapeTiles(teams[0]!, teams, season);
		const tied = shapeTiles(teams[2]!, teams, season);
		assert.strictEqual(tiles.prestigeRank, 2);
		assert.strictEqual(tied.prestigeRank, 2);
		assert.strictEqual(tiles.prestigeStars, tied.prestigeStars);
		assert.strictEqual(tiles.programs, 4);
	});

	test("the hidden prestige score itself is not sent to the page", () => {
		assert.notProperty(shapeTiles(teams[0]!, teams, season), "prestige");
	});

	test("the yards are per game with the yards allowed beside them", () => {
		const yards = { offense: 410.5, defense: 280 };
		const tiles = shapeTiles(teams[0]!, teams, season, yards);
		assert.strictEqual(tiles.yardsFor, 410.5);
		assert.strictEqual(tiles.yardsAgainst, 280);
		const none = shapeTiles(teams[0]!, teams, season);
		assert.isUndefined(none.yardsFor);
		assert.isUndefined(none.yardsAgainst);
	});

	test("the draft picks of the last five drafts are a total and the first round share", () => {
		const picks = { total: 7, firstRound: 2 };
		assert.deepStrictEqual(
			shapeTiles(teams[0]!, teams, season, undefined, picks).draftPicks,
			picks,
		);
		assert.isUndefined(shapeTiles(teams[0]!, teams, season).draftPicks);
	});

	test("titles are counted from the history", () => {
		const tiles = shapeTiles(teams[0]!, teams, season);
		assert.strictEqual(tiles.nationalTitles, 1);
		assert.strictEqual(tiles.conferenceTitles, 1);
	});
});

describe("yards per game", () => {
	const weeks = [
		stored(1, [
			{
				home: 0,
				away: 1,
				lines: [
					[0, 200, 0],
					[0, 0, 100],
					[1, 150, 20],
				],
			},
			{ home: 2, away: 3, lines: [[2, 999, 999]] },
		]),
		stored(2, [
			{
				home: 4,
				away: 0,
				lines: [
					[4, 100, 50],
					[0, 300, 10],
				],
			},
		]),
	];

	test("the yards a program gains and the yards it allows are averaged over its games", () => {
		assert.deepStrictEqual(yardsPerGame(0, weeks), {
			offense: (300 + 310) / 2,
			defense: (170 + 150) / 2,
		});
	});

	test("a program with no game in the weeks has no yards", () => {
		assert.isUndefined(yardsPerGame(7, weeks));
		assert.isUndefined(yardsPerGame(0, []));
	});
});

describe("draft picks", () => {
	const pick = (ctid: number | undefined, round: number) => ({
		draft: { round },
		collegeCareer: ctid === undefined ? undefined : { ctid },
	});
	const drafted = [pick(0, 1), pick(0, 1), pick(0, 4), pick(1, 1), pick(2, 7)];

	test("the drafted players of a program are counted, with those of the first round", () => {
		assert.deepStrictEqual(shapeDraftPicks(0, drafted), {
			total: 3,
			firstRound: 2,
		});
		assert.deepStrictEqual(shapeDraftPicks(3, drafted), {
			total: 0,
			firstRound: 0,
		});
	});

	test("classes drafted with no college record say nothing about any program", () => {
		assert.isUndefined(shapeDraftPicks(0, [pick(undefined, 1)]));
		assert.isUndefined(shapeDraftPicks(0, []));
	});
});
