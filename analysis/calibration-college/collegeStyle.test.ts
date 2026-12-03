import { assert, describe, test } from "vitest";
import { columnIndex, readerFor } from "../calibration-football/rowReader.ts";
import { STYLE_COLUMNS, styleCollector, toStylePlay } from "./collegeStyle.ts";

type StylePlay = ReturnType<typeof toStylePlay>;

type Side = {
	team: string;
	conference: string;
	passes: number;
	rushes: number;
	points: number;
};

const PLAYS_PER_SIDE = 4;

const side = (
	team: string,
	conference: string,
	passes: number,
	points: number,
): Side => ({
	team,
	conference,
	passes,
	rushes: PLAYS_PER_SIDE - passes,
	points,
});

const plays = (
	gameId: string,
	offense: Side,
	defense: Side,
	bothTopTier = true,
) =>
	Array.from(
		{ length: offense.passes + offense.rushes },
		(_, i): StylePlay => ({
			gameId,
			offense: offense.team,
			defense: defense.team,
			conference: offense.conference,
			isPass: i < offense.passes,
			isRush: i >= offense.passes,
			offenseScore: offense.points,
			defenseScore: defense.points,
			bothTopTier,
		}),
	);

const game = (gameId: string, a: Side, b: Side, bothTopTier = true) => [
	...plays(gameId, a, b, bothTopTier),
	...plays(gameId, b, a, bothTopTier),
];

const A = side("A", "East", 2, 30);
const B = side("B", "East", 2, 10);
const C = side("C", "West", 3, 21);
const D = side("D", "West", 3, 14);

const season = (games: number) =>
	Array.from({ length: games }, (_, i) => [
		...game(`east-${i}`, A, B),
		...game(`west-${i}`, C, D),
	]).flat();

const collect = (allPlays: readonly StylePlay[]) => {
	const collector = styleCollector();
	for (const play of allPlays) {
		collector.add(play);
	}
	return collector.result();
};

describe("styleCollector", () => {
	const result = collect(season(8));

	test("counts teams and games", () => {
		assert.strictEqual(result.teams, 4);
		assert.strictEqual(result.games, 16);
	});

	test("measures the pass share of each team", () => {
		assert.strictEqual(result.passShare.mean, 0.625);
		assert.strictEqual(result.passShare.min, 0.5);
		assert.strictEqual(result.passShare.max, 0.75);
		assert.strictEqual(result.passShare.sd, 0.125);
	});

	test("attributes the spread to conference when teams of a conference agree", () => {
		assert.closeTo(result.conferenceVarianceShare, 1, 1e-12);
		assert.closeTo(result.chanceVarianceShare, 1 / 3, 1e-12);
	});

	test("measures plays, points and margins per game", () => {
		assert.strictEqual(result.playsPerTeamGame, 4);
		assert.strictEqual(result.pointsPerTeamGame, 18.75);
		assert.strictEqual(result.pointsPerPlay, 18.75 / 4);
		assert.deepEqual(result.margin, {
			mean: 13.5,
			median: 13.5,
			share21Plus: 0,
		});
	});

	test("measures how much team scoring averages differ", () => {
		assert.closeTo(result.teamScoringSd, Math.sqrt(57.6875), 1e-9);
	});

	test("ignores a game that is not between two top-tier teams", () => {
		const extra = game(
			"lower",
			side("A", "East", 4, 70),
			side("Z", "Lower", 0, 0),
			false,
		);
		assert.deepEqual(collect([...season(8), ...extra]), result);
	});

	test("leaves out a team with fewer than eight games", () => {
		assert.strictEqual(collect(season(7)).teams, 0);
	});

	test("reads the final score from any play, scrimmage or not", () => {
		const kickoff: StylePlay = {
			...plays("east-0", A, B)[0]!,
			isPass: false,
			isRush: false,
			offenseScore: 37,
		};
		const withKickoff = collect([...season(8), kickoff]);
		assert.strictEqual(withKickoff.playsPerTeamGame, 4);
		assert.strictEqual(withKickoff.pointsPerTeamGame, 18.75 + 7 / 32);
	});
});

describe("toStylePlay", () => {
	const header = [...STYLE_COLUMNS];
	const row = [
		"401",
		"Iowa",
		"Ohio State",
		"Big Ten",
		"1",
		"0",
		"7",
		"3",
		"fbs",
		"fbs",
	];

	test("reads a play from a play-by-play row", () => {
		const index = columnIndex(header, STYLE_COLUMNS);
		assert.deepEqual(toStylePlay(readerFor(row, index)), {
			gameId: "401",
			offense: "Iowa",
			defense: "Ohio State",
			conference: "Big Ten",
			isPass: true,
			isRush: false,
			offenseScore: 7,
			defenseScore: 3,
			bothTopTier: true,
		});
	});

	test("a header without a needed column names it", () => {
		const short = header.filter((c) => c !== "offense_conference");
		assert.throws(
			() => columnIndex(short, STYLE_COLUMNS),
			/offense_conference/,
		);
	});
});
