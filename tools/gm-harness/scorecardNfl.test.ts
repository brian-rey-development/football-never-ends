import { assert, describe, test } from "vitest";
import {
	buildNflScorecard,
	groupOf,
	nflDraftPicks,
	nflPlayerSeasons,
	readTable,
} from "./scorecardNfl.ts";

const GAMES_HEADER =
	"game_id,season,game_type,away_team,away_score,home_team,home_score,spread_line,stadium";

const gameLine = (
	season: number,
	type: string,
	away: string,
	awayScore: number | "",
	home: string,
	homeScore: number | "",
	spread: number | "",
) =>
	`${season}_${type}_${away}_${home},${season},${type},${away},${awayScore},${home},${homeScore},${spread},"Field, The"`;

// Four teams play each other once, the top two meet in the final
const season = (year: number, champion: string, runnerUp: string) => [
	gameLine(year, "REG", "B", 10, "A", 30, 7),
	gameLine(year, "REG", "D", 14, "C", 21, 3),
	gameLine(year, "REG", "C", 17, "A", 20, 2.5),
	gameLine(year, "REG", "D", 13, "B", 10, -1),
	gameLine(year, "REG", "D", 3, "A", 24, 10),
	gameLine(year, "REG", "C", 28, "B", 7, ""),
	gameLine(year, "SB", runnerUp, 20, champion, 27, 3),
];

const SNAPS_HEADER =
	"game_id,season,game_type,player,pfr_player_id,position,team,offense_pct,defense_pct";
const PLAYERS_HEADER = "gsis_id,pfr_id,birth_date,rookie_season";
const PICKS_HEADER = "season,round,pick,pfr_player_id,position";
const STATS_HEADER =
	"player_id,season,attempts,completions,passing_yards,passing_tds,carries,rushing_yards,receiving_yards,def_sacks";

describe("readTable", () => {
	test("reads fields by column name and keeps commas inside quotes", () => {
		const [row] = readTable(
			`${GAMES_HEADER}\n${gameLine(2024, "REG", "B", 1, "A", 2, 3)}`,
		);
		assert.strictEqual(row?.("stadium"), "Field, The");
		assert.strictEqual(row?.("home_team"), "A");
	});

	test("a missing column is an error and not an empty value", () => {
		const [row] = readTable("a,b\n1,2");
		assert.throws(() => row?.("c"), /no c column/);
	});
});

describe("groupOf", () => {
	test("maps listed positions to the groups the sim has", () => {
		assert.deepEqual(["T", "C/G", "FS", "OLB", "K"].map(groupOf), [
			"OL",
			"OL",
			"DB",
			"F7",
			"ST",
		]);
	});

	test("the line and the linebackers are one group", () => {
		assert.deepEqual(["DE", "NT", "ILB", "LB"].map(groupOf), [
			"F7",
			"F7",
			"F7",
			"F7",
		]);
	});
});

describe("nflPlayerSeasons", () => {
	const snaps = readTable(
		[
			SNAPS_HEADER,
			"g1,2024,REG,Quinn,QuinA00,QB,A,1,0",
			"g2,2024,REG,Quinn,QuinA00,QB,A,0,0",
			"g3,2024,POST,Quinn,QuinA00,QB,A,1,0",
			"g1,2024,REG,Sam,SamB00,SS,A,0,0.5",
			"g1,2024,REG,Nobody,,WR,A,1,0",
		].join("\n"),
	);
	const players = readTable(
		[
			PLAYERS_HEADER,
			"00-1,QuinA00,1996-03-01,2019",
			"00-2,,1990-01-01,2012",
		].join("\n"),
	);
	const rows = nflPlayerSeasons(snaps, players);

	test("a start is a regular season game with snaps on offense or defense", () => {
		const quinn = rows.find((row) => row.id === "QuinA00");
		assert.deepInclude(quinn, { games: 2, starts: 1, age: 28, group: "QB" });
		assert.strictEqual(quinn?.entrySeason, 2019);
	});

	test("a player without a bio has no age and rows without an id are dropped", () => {
		const sam = rows.find((row) => row.id === "SamB00");
		assert.strictEqual(sam?.starts, 1);
		assert.isNaN(sam?.age);
		assert.lengthOf(rows, 2);
	});
});

describe("the eleven starters of a team in a game", () => {
	// Twelve players of one team with a falling share of the offense snaps, the fourth of them without an id
	const offense = Array.from({ length: 12 }, (_, i) => {
		const id = i === 3 ? "" : `Off${i}`;
		return `g1,2024,REG,Player ${i},${id},WR,A,${(1 - i * 0.04).toFixed(2)},0`;
	});
	const rows = nflPlayerSeasons(
		readTable(
			[
				SNAPS_HEADER,
				...offense,
				"g1,2024,REG,Rival,Riv0,WR,B,0.3,0",
				"g1,2024,REG,Both,Both0,CB,A,0.01,0.9",
			].join("\n"),
		),
		readTable(PLAYERS_HEADER),
	);
	const startsOf = (id: string) => rows.find((row) => row.id === id)?.starts;

	test("the twelfth by snap share does not start, however much he played", () => {
		assert.strictEqual(startsOf("Off10"), 1);
		assert.strictEqual(startsOf("Off11"), 0);
		assert.strictEqual(startsOf("Both0"), 1);
	});

	test("a player without an id still takes his place among the eleven", () => {
		const started = rows.filter(
			(row) => row.id.startsWith("Off") && row.starts,
		);
		assert.lengthOf(started, 10);
	});

	test("each team has its own eleven", () => {
		assert.strictEqual(startsOf("Riv0"), 1);
	});
});

describe("nflDraftPicks", () => {
	test("leaves kickers out and gives a pick without an id one that matches nobody", () => {
		const picks = nflDraftPicks(
			readTable(
				[
					PICKS_HEADER,
					"2020,1,1,BurrJo01,QB",
					"2020,5,150,,G",
					"2020,6,190,KickA00,K",
				].join("\n"),
			),
		);
		assert.deepEqual(picks, [
			{ id: "BurrJo01", firstSeason: 2020, round: 1 },
			{ id: "pick-2020-150", firstSeason: 2020, round: 5 },
		]);
	});
});

describe("buildNflScorecard", () => {
	const games = [
		GAMES_HEADER,
		...season(2024, "A", "C"),
		...season(2025, "C", "A"),
		gameLine(2026, "REG", "B", "", "A", "", 4),
	].join("\n");
	const stats = [2024, 2025].map((year) =>
		[
			STATS_HEADER,
			`p1,${year},500,330,4100,30,40,150,0,0`,
			`p2,${year},0,0,0,0,250,1100,300,0`,
		].join("\n"),
	);
	const GAMES_PER_SEASON = 6;
	const built = buildNflScorecard(
		{
			games,
			players: PLAYERS_HEADER,
			draftPicks: PICKS_HEADER,
			snaps: [SNAPS_HEADER],
			stats,
		},
		GAMES_PER_SEASON,
	);
	const value = (key: string) => built.metrics[key]?.value;

	test("stops at the last season with every game scored", () => {
		assert.deepEqual(built.windows.teamsAndGames, [2002, 2025]);
	});

	test("the final names the finalists and the champion changes hands", () => {
		assert.strictEqual(value("repeatFinalistsPer10"), 20);
		assert.strictEqual(value("playoffTurnover"), 0);
	});

	test("the posted favourite is read from the sign of spread_line", () => {
		// Lines 7 and 10 are home favourites that won
		assert.strictEqual(value("postedFavouriteWinBig"), 1);
		// Lines 3, 2.5 and -1: the home favourites won twice and the away favourite D won
		assert.strictEqual(value("postedFavouriteWinClose"), 1);
	});

	test("the rows with a verdict do not read spread_line", () => {
		const unlined = buildNflScorecard(
			{
				games: games.replace(/,(-?[\d.]+),"Field/g, ',,"Field'),
				players: PLAYERS_HEADER,
				draftPicks: PICKS_HEADER,
				snaps: [SNAPS_HEADER],
				stats,
			},
			GAMES_PER_SEASON,
		);
		assert.isNaN(unlined.metrics.postedExpectedMarginSd?.value);
		for (const key of [
			"expectedMarginSd",
			"residualMarginSd",
			"bigLineShare",
		]) {
			assert.isFalse(Number.isNaN(value(key)), key);
			assert.strictEqual(unlined.metrics[key]?.value, value(key), key);
		}
	});

	test("a three game season is read at the pace of seventeen", () => {
		assert.closeTo(value("leaderPassYds") ?? 0, (4100 * 17) / 3, 1e-6);
	});
});
