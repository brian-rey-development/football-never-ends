import { assert, describe, test } from "vitest";
import type { CollegeSeason, CollegeTeam } from "@fne/college";
import { shapeHeader } from "./header.ts";
import {
	COLLEGE_SEASON,
	lineOf,
	teamOf,
	standingOf,
	seasonDocOf,
	rankingOf,
} from "../../../test/fixtures/college.ts";
import { AAA, BBB, CCC, DDD } from "./fixtures.ts";

describe("header", () => {
	const header = (rest: Partial<CollegeSeason>, team = AAA) =>
		shapeHeader(team, seasonDocOf(rest));

	test("it names the program with its nickname, conference and division", () => {
		const head = header({}, teamOf(0, "PSU", { name: "Penn State" }));
		assert.strictEqual(head.name, "Penn State");
		assert.strictEqual(head.conference, "ACC");
		assert.strictEqual(head.division, "North");
		assert.isString(head.nickname);
	});

	test("it carries the record, the conference record and the place in the rankings", () => {
		const head = header({
			revealedWeek: 9,
			standings: [standingOf(0, 8, 1, 5, 1)],
			rankings: [rankingOf(9, [3, 0])],
		});
		assert.deepStrictEqual(
			[head.won, head.lost, head.confWon, head.confLost],
			[8, 1, 5, 1],
		);
		assert.strictEqual(head.rank, 2);
		assert.isFalse(head.finalRank);
		assert.isFalse(
			header({ rankings: [rankingOf(9, [3])] }).rank !== undefined,
		);
	});

	test("the rankings of a finished season are the final ones", () => {
		assert.isTrue(header({ revealedWeek: 18 }).finalRank);
	});

	test("the national champion and the conference champion are marked", () => {
		const postseason = {
			titleGames: [
				{
					week: 14,
					home: 0,
					away: 1,
					neutral: true,
					label: "ACC Championship",
					score: [31, 20] as [number, number],
				},
				{
					week: 14,
					home: 2,
					away: 3,
					neutral: true,
					label: "Big West Championship",
					score: [10, 17] as [number, number],
				},
			],
			bowls: [],
			playoff: { seeds: [3, 0, 1], rounds: [] },
			champion: 0,
		};
		const winner = header({ postseason }, AAA);
		assert.isTrue(winner.nationalChampion);
		assert.isTrue(winner.conferenceChampion);
		const beaten = header({ postseason }, BBB);
		assert.isFalse(beaten.nationalChampion);
		assert.isFalse(beaten.conferenceChampion);
		assert.isTrue(header({ postseason }, DDD).conferenceChampion);
	});

	test("the playoff seed is the place among the seeds", () => {
		const postseason = {
			titleGames: [],
			bowls: [],
			playoff: { seeds: [3, 0, 1], rounds: [] },
		};
		assert.strictEqual(header({ postseason }, AAA).seed, 2);
		assert.strictEqual(header({ postseason }, DDD).seed, 1);
		assert.isUndefined(header({ postseason }, CCC).seed);
		assert.isUndefined(header({}, CCC).seed);
	});

	test("the head coach record counts the seasons that carry his name", () => {
		const coached = teamOf(0, "AAA", {
			history: [
				lineOf(2024, 4, 8, { coach: "Someone Else" }),
				lineOf(2025, 10, 3),
				lineOf(2026, 9, 4),
			],
		});
		const head = header({}, coached);
		assert.strictEqual(head.coach, "Owen Miller");
		assert.strictEqual(head.coachSince, 2025);
		assert.deepStrictEqual([head.coachWon, head.coachLost], [19, 7]);
		assert.strictEqual(head.scheme, "Air raid");
	});

	test("a finished season names the coach who led it and not the one hired for the next", () => {
		const hired = teamOf(0, "AAA", {
			regime: {
				coach: "Pat Newcomer",
				startSeason: COLLEGE_SEASON + 1,
				family: "spread",
			} as CollegeTeam["regime"],
			history: [
				lineOf(2025, 10, 3),
				lineOf(2026, 9, 4),
				lineOf(COLLEGE_SEASON, 8, 5),
			],
		});
		const head = header({ standings: [standingOf(0, 8, 5, 5, 3)] }, hired);
		assert.strictEqual(head.coach, "Owen Miller");
		assert.strictEqual(head.coachSince, 2025);
		assert.deepStrictEqual([head.coachWon, head.coachLost], [27, 12]);
		assert.strictEqual(head.scheme, "");
	});

	test("the first season of a new coach shows him with his own scheme", () => {
		const hired = teamOf(0, "AAA", {
			regime: {
				coach: "Pat Newcomer",
				startSeason: COLLEGE_SEASON,
				family: "spread",
			} as CollegeTeam["regime"],
			history: [lineOf(2026, 9, 4)],
		});
		const head = header({}, hired);
		assert.strictEqual(head.coach, "Pat Newcomer");
		assert.strictEqual(head.coachSince, COLLEGE_SEASON);
		assert.deepStrictEqual([head.coachWon, head.coachLost], [0, 0]);
		assert.strictEqual(head.scheme, "Spread");
	});

	test("a season in progress adds its record to the coach record until it is in the history", () => {
		const coached = teamOf(0, "AAA", { history: [lineOf(2026, 9, 4)] });
		const midSeason = header(
			{ standings: [standingOf(0, 3, 1, 2, 0)] },
			coached,
		);
		assert.deepStrictEqual([midSeason.coachWon, midSeason.coachLost], [12, 5]);
		const closed = teamOf(0, "AAA", {
			history: [lineOf(2026, 9, 4), lineOf(COLLEGE_SEASON, 3, 1)],
		});
		const done = header({ standings: [standingOf(0, 3, 1, 2, 0)] }, closed);
		assert.deepStrictEqual([done.coachWon, done.coachLost], [12, 5]);
	});
});
