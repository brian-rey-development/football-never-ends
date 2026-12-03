import { assert, describe, test } from "vitest";
import { playoffRace, type StandingsTeam } from "./model.ts";

const SEEDS = { maxPlayoffSeed: 7, maxPlayoffSeedNoPlayIn: 7 };
const PLAY_IN = { maxPlayoffSeed: 8, maxPlayoffSeedNoPlayIn: 6 };

const team = (tid: number, won: number, lost: number) =>
	({ tid, seasonAttrs: { won, lost } }) as unknown as StandingsTeam;

// Fourteen teams, best record first, two wins apart from one to the next
const ranked = Array.from({ length: 14 }, (_, i) => team(i, 14 - i, 3 + i));

describe("playoffRace", () => {
	test("seeds above the play-in line are in, the rest of the seeds play in", () => {
		const groups = playoffRace(ranked, PLAY_IN).map((row) => row.group);
		assert.deepStrictEqual(groups.slice(0, 9), [
			...Array(6).fill("seeded"),
			"playIn",
			"playIn",
			"hunt",
		]);
	});

	test("lists the seeds and the first three teams out", () => {
		const rows = playoffRace(ranked, SEEDS);
		assert.lengthOf(rows, 10);
		assert.deepStrictEqual(
			rows.map((row) => row.seed),
			[1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
		);
		assert.isTrue(rows.slice(0, 7).every((row) => row.group === "seeded"));
		assert.isTrue(rows.slice(7).every((row) => row.group === "hunt"));
	});

	test("counts games behind the last seed only for the teams chasing it", () => {
		const rows = playoffRace(ranked, SEEDS);
		assert.isUndefined(rows[6]!.back);
		assert.deepStrictEqual(
			rows.slice(7).map((row) => row.back),
			[1, 2, 3],
		);
	});

	test("a short league shows every team without padding", () => {
		assert.lengthOf(playoffRace(ranked.slice(0, 5), SEEDS), 5);
	});
});
