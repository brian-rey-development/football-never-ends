import { assert, describe, test } from "vitest";
import { assertPlausible, type SeasonCounts } from "./nflChecks.ts";
import type { Play } from "./types.ts";

const SNAPS = 1000;
const GAMES = 272;

const play = (kind: Play["kind"]): Play => ({
	down: 1,
	toGo: 10,
	kind,
	intendedYds: undefined,
	complete: false,
	interception: false,
	yds: 0,
	yardsToGoal: 70,
	quarter: 1,
	minutesLeft: 10,
	scoreDiff: 0,
	td: false,
	drive: "d",
	period: 2024,
	passerId: undefined,
	rusherId: undefined,
	targetId: undefined,
	teamGame: "g",
	team: "t",
});

const plays = () => [
	...Array.from({ length: 940 }, () => play("pass")),
	...Array.from({ length: 60 }, () => play("sack")),
];

const counts = (nullifiedSnaps: number): SeasonCounts => ({
	sack: 60,
	qb_scramble: 10,
	qb_kneel: 10,
	missingYards: 0,
	nullifiedSnaps,
});

describe("assertPlausible", () => {
	test("accepts a nullified share like a real season", () => {
		assert.doesNotThrow(() => {
			assertPlausible(2024, GAMES, plays(), counts(SNAPS * 0.07));
		});
	});

	test("rejects a season where penalty rows were not recognised", () => {
		assert.throws(
			() => assertPlausible(2024, GAMES, plays(), counts(0)),
			/nullified by a penalty/,
		);
	});

	test("rejects a season where every no-play row counts as nullified", () => {
		assert.throws(
			() => assertPlausible(2024, GAMES, plays(), counts(SNAPS * 0.3)),
			/nullified by a penalty/,
		);
	});
});
