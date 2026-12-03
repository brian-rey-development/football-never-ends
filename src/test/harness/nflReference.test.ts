import { assert, describe, test } from "vitest";
import {
	buildReference,
	latestFullSeason,
	parseGames,
	sumTeamSeasons,
	winPersistence,
	winSpread,
	type TeamSeason,
} from "../../../tools/gm-harness/nflReference.ts";

const HEADER =
	"game_id,season,game_type,away_team,away_score,home_team,home_score";

const csv = (...lines: string[]) => [HEADER, ...lines].join("\n");

const rowsFor = (seasons: number[][]): TeamSeason[] =>
	seasons.flatMap((wins, s) =>
		wins.map((w, t) => ({
			season: 2002 + s,
			team: `T${t}`,
			wins: w,
			losses: 16 - w,
			ties: 0,
		})),
	);

describe("parseGames", () => {
	test("keeps only scored regular season games", () => {
		const games = parseGames(
			csv(
				"a,2020,REG,AAA,10,BBB,20",
				"b,2020,POST,AAA,10,BBB,20",
				"c,2020,REG,AAA,,BBB,",
			),
		);
		assert.strictEqual(games.length, 1);
		assert.deepEqual(games[0], {
			season: 2020,
			away: "AAA",
			awayScore: 10,
			home: "BBB",
			homeScore: 20,
		});
	});

	test("reads columns by header name, not position", () => {
		const games = parseGames(
			"home_score,home_team,away_score,away_team,game_type,season\n7,H,3,A,REG,2010",
		);
		assert.deepEqual(games[0], {
			season: 2010,
			away: "A",
			awayScore: 3,
			home: "H",
			homeScore: 7,
		});
	});

	test("throws when a needed column is missing", () => {
		assert.throws(() => parseGames("season,game_type\n2020,REG"), /away_team/);
	});
});

describe("sumTeamSeasons", () => {
	const games = parseGames(
		csv(
			"a,2020,REG,AAA,10,BBB,20",
			"b,2020,REG,AAA,17,BBB,17",
			"c,2020,REG,BBB,3,AAA,0",
		),
	);

	test("counts wins, losses and ties per team", () => {
		const rows = sumTeamSeasons(games, 2020, 2020);
		const aaa = rows.find((r) => r.team === "AAA");
		const bbb = rows.find((r) => r.team === "BBB");
		assert.deepEqual(aaa, {
			season: 2020,
			team: "AAA",
			wins: 0,
			losses: 2,
			ties: 1,
		});
		assert.deepEqual(bbb, {
			season: 2020,
			team: "BBB",
			wins: 2,
			losses: 0,
			ties: 1,
		});
	});

	test("filters by season range", () => {
		assert.strictEqual(sumTeamSeasons(games, 2021, 2030).length, 0);
	});

	test("merges relocated franchises under one code", () => {
		const moved = parseGames(
			csv(
				"a,2015,REG,SD,10,OAK,3",
				"b,2020,REG,LAC,10,LV,3",
				"c,2010,REG,STL,1,LA,0",
			),
		);
		const teams = sumTeamSeasons(moved, 2002, 2030).map((r) => r.team);
		assert.sameMembers([...new Set(teams)], ["LAC", "LV", "LA"]);
	});
});

describe("latestFullSeason", () => {
	test("ignores a season whose last games are not played yet", () => {
		const text = csv(
			"a,2023,REG,A,1,B,0",
			"b,2024,REG,A,1,B,0",
			"c,2025,REG,A,1,B,0",
			"d,2025,REG,A,,B,",
		);
		assert.strictEqual(latestFullSeason(text, 1), 2024);
	});

	test("ignores a season with too few games on the schedule so far", () => {
		const text = csv(
			"a,2023,REG,A,1,B,0",
			"b,2023,REG,A,1,B,0",
			"c,2024,REG,A,1,B,0",
		);
		assert.strictEqual(latestFullSeason(text, 2), 2023);
	});

	test("throws when no season is complete", () => {
		assert.throws(
			() => latestFullSeason(csv("a,2025,REG,A,,B,"), 1),
			/full season/,
		);
	});
});

describe("winSpread and winPersistence", () => {
	test("spread is the mean over seasons of the sample sd across teams", () => {
		const rows = rowsFor([
			[4, 3, 2, 1],
			[4, 3, 2, 1],
			[3, 3, 3, 3],
		]);
		assert.approximately(
			winSpread(rows),
			(2 * Math.sqrt(5 / 3) + 0) / 3,
			1e-12,
		);
	});

	test("a repeating ranking persists perfectly", () => {
		const rows = rowsFor([
			[4, 3, 2, 1],
			[4, 3, 2, 1],
			[4, 3, 2, 1],
		]);
		assert.approximately(winPersistence(rows), 1, 1e-12);
	});

	test("a reversed ranking gives a negative value", () => {
		const rows = rowsFor([
			[4, 3, 2, 1],
			[1, 2, 3, 4],
			[4, 3, 2, 1],
		]);
		assert.approximately(winPersistence(rows), -1, 1e-12);
	});

	test("pairs only link consecutive seasons of the same team", () => {
		const rows = rowsFor([
			[4, 3, 2, 1],
			[4, 3, 2, 1],
		]).filter((r) => !(r.season === 2003 && r.team === "T0"));
		assert.approximately(winPersistence(rows), 1, 1e-12);
	});
});

describe("buildReference", () => {
	test("stores the constants next to the rows they come from", () => {
		const text = csv(
			"a,2002,REG,A,10,B,3",
			"b,2003,REG,A,10,B,3",
			"c,2004,REG,A,3,B,10",
		);
		const ref = buildReference(text, 1);
		assert.strictEqual(ref.firstSeason, 2002);
		assert.strictEqual(ref.lastSeason, 2004);
		assert.strictEqual(ref.rows.length, 6);
		assert.approximately(ref.winSpread, winSpread(ref.rows), 1e-12);
		assert.approximately(ref.winPersistence, winPersistence(ref.rows), 1e-12);
		assert.strictEqual(ref.perSeasonSpread.length, 3);
	});
});
