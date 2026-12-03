import { assert, beforeAll, describe, test } from "vitest";
import type { SeasonFacts } from "../../core/college/io/facts.ts";
import g from "../../util/g.ts";
import { shapeProgram } from "./page.ts";
import {
	COLLEGE_SEASON,
	standingOf,
	seasonDocOf,
	gameOf,
	factsOf,
} from "../../../test/fixtures/college.ts";
import { AAA, TEAMS, bio, rosterOf } from "./fixtures.ts";

// Roster rows carry jersey numbers, which read the league setting and fall back to the defaults when it is unset
beforeAll(() => {
	g.setWithoutSavingToDB("jerseyNumbers", undefined);
});

const RECORD = [standingOf(0, 9, 3, 6, 2), standingOf(1, 3, 9, 2, 6)];

describe("a whole program page", () => {
	const roster = rosterOf([[10, 0, "QB", 0, 2, 0]]);
	const page = () =>
		shapeProgram({
			team: AAA,
			teams: TEAMS,
			doc: seasonDocOf({
				revealedWeek: 1,
				standings: [standingOf(0, 1, 0, 1, 0), standingOf(1, 0, 1, 0, 1)],
				leaders: [
					{
						category: "Passing Yards",
						players: [
							{ pid: 10, name: "Zach Banks", pos: "QB", ctid: 0, value: 4 },
						],
					},
				],
			}),
			facts: factsOf([gameOf(1, 0, 1, 30, 10, { conference: true })], {
				players: new Map([[10, { ctid: 0, stats: { gp: 1, pssYds: 300 } }]]),
			}),
			roster,
			bios: [bio(10)],
			upcoming: [],
			draftYear: COLLEGE_SEASON,
		});

	test("a leader whose row is gone keeps the name the season document recorded", () => {
		const leaders = shapeProgram({
			team: AAA,
			teams: TEAMS,
			doc: seasonDocOf({
				leaders: [
					{
						category: "Passing Yards",
						players: [
							{ pid: 99, name: "Zach Banks", pos: "QB", ctid: 0, value: 4 },
						],
					},
				],
			}),
			facts: factsOf([gameOf(1, 0, 1, 30, 10)], {
				players: new Map([[99, { ctid: 0, stats: { pssYds: 300 } }]]),
			}),
			roster,
			bios: [],
			upcoming: [],
			draftYear: COLLEGE_SEASON,
		}).overview.leaders;
		assert.strictEqual(leaders[0]!.leader!.name, "Zach Banks");
	});

	test("a leader who left after the season keeps the name the offseason recorded", () => {
		const leaders = shapeProgram({
			team: AAA,
			teams: TEAMS,
			doc: seasonDocOf({ departed: { 99: "Matt Howard" } }),
			facts: factsOf([gameOf(1, 0, 1, 30, 10)], {
				players: new Map([[99, { ctid: 0, stats: { pssYds: 300 } }]]),
			}),
			roster,
			bios: [],
			upcoming: [],
			draftYear: COLLEGE_SEASON,
		}).overview.leaders;
		assert.strictEqual(leaders[0]!.leader!.name, "Matt Howard");
	});

	test("no key anywhere in it names a rating", () => {
		const keys = new Set<string>();
		const walk = (value: unknown) => {
			if (Array.isArray(value)) {
				value.forEach(walk);
			} else if (value && typeof value === "object") {
				for (const [key, inner] of Object.entries(value)) {
					keys.add(key);
					walk(inner);
				}
			}
		};
		walk(page());
		for (const hidden of ["ovr", "pot", "ratings", "skills"]) {
			assert.isFalse(keys.has(hidden), hidden);
		}
	});

	test("a season whose game results were not kept says so beside its record", () => {
		const shaped = (facts: SeasonFacts | undefined, standings = RECORD) =>
			shapeProgram({
				team: AAA,
				teams: TEAMS,
				doc: seasonDocOf({ revealedWeek: 18, standings }),
				facts,
				roster: undefined,
				bios: [],
				upcoming: [],
				draftYear: COLLEGE_SEASON,
			});
		assert.isFalse(shaped(undefined).resultsKept);
		assert.isFalse(shaped(factsOf([])).resultsKept);
		assert.isTrue(shaped(factsOf([gameOf(1, 0, 1, 30, 10)])).resultsKept);
		assert.isTrue(shaped(undefined, []).resultsKept);
	});

	test("an empty season shapes without facts, roster or games", () => {
		const empty = shapeProgram({
			team: AAA,
			teams: TEAMS,
			doc: seasonDocOf({}),
			facts: undefined,
			roster: undefined,
			bios: [],
			upcoming: [],
			draftYear: COLLEGE_SEASON,
		});
		assert.deepStrictEqual(empty.overview.margins, []);
		assert.deepStrictEqual(empty.overview.percentiles, []);
		assert.deepStrictEqual(empty.roster.rows, []);
		assert.deepStrictEqual(empty.schedule.games, []);
	});
});
