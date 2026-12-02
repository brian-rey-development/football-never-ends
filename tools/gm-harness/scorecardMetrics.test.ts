import { assert, describe, test } from "vitest";
import {
	ageMetrics,
	clusteredCorrelation,
	debuts,
	draftMetrics,
	fromSamples,
	gameMetrics,
	leaderMetrics,
	maxOf,
	minOf,
	seasonLines,
	stabilityMetrics,
	strengthVariance,
	teamMetrics,
	type Game,
	type PlayerSeason,
	type StatLine,
	type TeamSeason,
} from "./scorecardMetrics.ts";

const TOLERANCE = 1e-9;

const team = (
	season: number,
	name: string,
	wins: number,
	over: Partial<TeamSeason> = {},
): TeamSeason => ({
	season,
	team: name,
	wins,
	losses: 17 - wins,
	ties: 0,
	playoffs: false,
	finalist: false,
	champion: false,
	...over,
});

const valueOf = (estimates: Record<string, { value: number }>, key: string) =>
	estimates[key]?.value ?? Number.NaN;

describe("fromSamples", () => {
	test("mean and standard error, ignoring values that are not numbers", () => {
		const estimate = fromSamples([1, 3, Number.NaN]);
		assert.strictEqual(estimate.value, 2);
		assert.closeTo(estimate.se, 1, TOLERANCE);
		assert.strictEqual(estimate.n, 2);
		assert.strictEqual(estimate.df, 1);
	});
});

describe("minOf and maxOf", () => {
	test("fold an array too long to spread into Math.min", () => {
		const long = Array.from({ length: 300_000 }, (_, i) => i - 7);
		assert.strictEqual(minOf(long), -7);
		assert.strictEqual(maxOf(long), 299_992);
		assert.strictEqual(minOf([]), Infinity);
	});
});

describe("teamMetrics", () => {
	const field = { playoffs: true };
	const rows = [
		team(2020, "A", 13, { ...field, finalist: true, champion: true }),
		team(2020, "B", 9, { ...field, finalist: true }),
		team(2020, "C", 8),
		team(2020, "D", 4),
		team(2021, "A", 12, { ...field, finalist: true }),
		team(2021, "B", 8),
		team(2021, "C", 10, { ...field, finalist: true, champion: true }),
		team(2021, "D", 4),
	];
	const metrics = teamMetrics(rows);

	test("win spread is the mean of each season's sd", () => {
		const sd2020 = Math.sqrt((4.5 ** 2 + 0.5 ** 2 + 0.5 ** 2 + 4.5 ** 2) / 3);
		const sd2021 = Math.sqrt((3.5 ** 2 + 0.5 ** 2 + 1.5 ** 2 + 4.5 ** 2) / 3);
		assert.closeTo(valueOf(metrics, "winSd"), (sd2020 + sd2021) / 2, 1e-6);
	});

	test("a sixteen game season is read at the pace of seventeen", () => {
		const short = [8, 12, 4, 8].map((wins, i) => ({
			...team(2019, String(i), wins),
			losses: 16 - wins,
		}));
		const long = short.map((row) => ({
			...row,
			wins: (row.wins * 17) / 16,
			losses: 17 - (row.wins * 17) / 16,
		}));
		assert.closeTo(
			valueOf(teamMetrics(short), "winSd"),
			valueOf(teamMetrics(long), "winSd"),
			1e-6,
		);
	});

	test("turnover is the share of the field that missed the year before", () => {
		assert.strictEqual(valueOf(metrics, "playoffTurnover"), 0.5);
	});

	test("counts teams with 12 or more and with 4 or fewer wins", () => {
		assert.strictEqual(valueOf(metrics, "teams12Plus"), 1);
		assert.strictEqual(valueOf(metrics, "teams4Minus"), 1);
	});

	test("one of the two finalists of 2021 was there in 2020", () => {
		assert.strictEqual(valueOf(metrics, "repeatFinalistsPer10"), 10);
	});

	test("persistence is 1 when the order holds and -1 when it flips", () => {
		const flipped = rows.map((row) =>
			row.season === 2021 ? team(2021, row.team, 17 - row.wins) : row,
		);
		assert.isAbove(valueOf(metrics, "winPersistence"), 0.9);
		assert.isBelow(valueOf(teamMetrics(flipped), "winPersistence"), -0.9);
	});

	test("distinct champions over each window of ten seasons", () => {
		const dynasty = Array.from({ length: 11 }, (_, i) =>
			team(2000 + i, i < 6 ? "A" : `T${i}`, 12, { champion: true }),
		);
		// Seasons 2000 to 2009 have A and four others, 2001 to 2010 have A and five others
		assert.strictEqual(valueOf(teamMetrics(dynasty), "championsPer10"), 5.5);
		assert.isNaN(valueOf(metrics, "championsPer10"));
	});
});

const game = (
	home: string,
	away: string,
	homePts: number,
	awayPts: number,
	posted = Number.NaN,
	season = 2020,
): Game => ({ season, home, away, homePts, awayPts, posted });

describe("seasonLines", () => {
	// A wins by 10 at home and by 6 away, and every other home team wins by 2
	const games = [
		game("A", "B", 30, 20),
		game("C", "A", 20, 26),
		game("A", "D", 30, 20),
		game("B", "C", 22, 20),
		game("D", "B", 22, 20),
		game("C", "D", 22, 20),
	];
	const lines = seasonLines(games);

	test("a line is the home edge plus the gap in mean margin of the other games", () => {
		// Without A at B the other five home margins average 2. A's other two games are a win by 6 away and by 10 at home, B's a win by 2 at home and a loss by 2 away.
		const edge = (-6 + 10 + 2 + 2 + 2) / 5;
		const a = (6 + edge + 10 - edge) / 2;
		const b = (2 - edge + (-2 + edge)) / 2;
		assert.closeTo(lines[0] ?? 0, edge + a - b, TOLERANCE);
	});

	test("a game's own score does not move its line", () => {
		const rout = games.map((g, i) => (i === 0 ? { ...g, homePts: 90 } : g));
		assert.closeTo(seasonLines(rout)[0] ?? 0, lines[0] ?? 1, TOLERANCE);
		assert.notStrictEqual(seasonLines(rout)[1], lines[1]);
	});

	test("a team with one game has no line", () => {
		assert.isNaN(seasonLines([game("A", "B", 30, 20)])[0]);
	});

	test("the favourite rows are read off this line and not the posted one", () => {
		const metrics = gameMetrics(games);
		assert.isNaN(valueOf(metrics, "postedExpectedMarginSd"));
		assert.strictEqual(valueOf(metrics, "favouriteWinBig"), 1);
		assert.isAbove(valueOf(metrics, "expectedMarginSd"), 0);
	});
});

describe("gameMetrics", () => {
	const games = [
		game("A", "B", 30, 10, 9),
		game("C", "D", 14, 21, 8),
		game("A", "C", 20, 17, 2),
		game("B", "D", 10, 13, -1),
		game("A", "D", 24, 24, 5),
		game("B", "C", 7, 28),
	];
	const metrics = gameMetrics(games);

	test("favourite win rate by size of the line, ties and unlined games left out", () => {
		assert.strictEqual(valueOf(metrics, "postedFavouriteWinBig"), 0.5);
		assert.strictEqual(valueOf(metrics, "postedFavouriteWinClose"), 1);
		assert.isNaN(valueOf(metrics, "postedFavouriteWinMid"));
	});

	test("an away favourite wins when the home margin is negative", () => {
		const upset = gameMetrics([game("A", "B", 21, 20, -2)]);
		assert.strictEqual(valueOf(upset, "postedFavouriteWinClose"), 0);
	});

	test("blowouts are 17 or more and one score games 8 or less", () => {
		assert.closeTo(valueOf(metrics, "blowoutShare"), 2 / 6, TOLERANCE);
		assert.closeTo(valueOf(metrics, "oneScoreShare"), 4 / 6, TOLERANCE);
	});

	test("big lines are counted among the lined games only", () => {
		assert.closeTo(valueOf(metrics, "postedBigLineShare"), 2 / 5, TOLERANCE);
	});
});

// Small deterministic generator, so the synthetic league is the same on every run
const seeded = (seed: number) => {
	let state = seed;
	const uniform = () => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
		return (state + 0.5) / 2 ** 32;
	};
	return () =>
		Math.sqrt(-2 * Math.log(uniform())) * Math.cos(2 * Math.PI * uniform());
};

const syntheticLeague = (strengthSd: number, noiseSd: number) => {
	const normal = seeded(7);
	const strengths = Array.from({ length: 200 }, () => strengthSd * normal());
	const games: Game[] = [];
	for (let round = 1; round <= 17; round++) {
		for (let home = 0; home < strengths.length; home++) {
			const away = (home + round * 7) % strengths.length;
			const gap = (strengths[home] ?? 0) - (strengths[away] ?? 0);
			games.push(
				game(String(home), String(away), 2 + gap + noiseSd * normal(), 0, gap),
			);
		}
	}
	return games;
};

describe("strengthVariance", () => {
	test("recovers the spread of team strength without seeing the ratings", () => {
		const { strength } = strengthVariance(syntheticLeague(5, 12));
		assert.closeTo(Math.sqrt(strength), 5, 0.6);
	});

	test("finds no strength in a league of equal teams", () => {
		const { strength } = strengthVariance(syntheticLeague(0, 12));
		assert.isBelow(Math.sqrt(strength), 1.5);
	});

	test("splits the margin into strength and noise", () => {
		const metrics = gameMetrics(syntheticLeague(5, 12));
		assert.closeTo(valueOf(metrics, "gameNoiseSd"), 12, 0.6);
		assert.closeTo(valueOf(metrics, "postedResidualMarginSd"), 12, 0.6);
		assert.closeTo(
			valueOf(metrics, "postedExpectedMarginSd"),
			5 * Math.SQRT2,
			0.6,
		);
	});

	test("the line from the scores is the true gap plus the noise of two 33 game means", () => {
		// Each team mean keeps 1/33 of the game noise and of its opponents' strength
		const meanNoise = (2 * (12 ** 2 + 5 ** 2)) / 33;
		const metrics = gameMetrics(syntheticLeague(5, 12));
		assert.closeTo(
			valueOf(metrics, "expectedMarginSd"),
			Math.sqrt(2 * 5 ** 2 + meanNoise),
			0.6,
		);
		assert.closeTo(
			valueOf(metrics, "residualMarginSd"),
			Math.sqrt(12 ** 2 + meanNoise),
			0.6,
		);
	});

	test("the same teams give wider lines than equal teams", () => {
		const big = (league: Game[]) =>
			valueOf(gameMetrics(league), "bigLineShare");
		assert.isAbove(big(syntheticLeague(5, 12)), big(syntheticLeague(0, 12)));
	});
});

const line = (
	id: string,
	season: number,
	over: Partial<StatLine> = {},
): StatLine => ({
	season,
	id,
	att: 0,
	cmp: 0,
	passYds: 0,
	passTd: 0,
	carries: 0,
	rushYds: 0,
	recYds: 0,
	sacks: 0,
	...over,
});

describe("leaderMetrics", () => {
	const lines = [
		line("a", 2020, { passYds: 4000, rushYds: 100 }),
		line("b", 2020, { passYds: 3800, rushYds: 950 }),
		line("a", 2021, { passYds: 4500, rushYds: 990 }),
		line("b", 2021, { passYds: 3900, rushYds: 1200 }),
	];
	const metrics = leaderMetrics(
		lines,
		new Map([
			[2020, 16],
			[2021, 17],
		]),
	);

	test("leaders are the season maximum at the pace of 17 games", () => {
		assert.closeTo(
			valueOf(metrics, "leaderPassYds"),
			((4000 * 17) / 16 + 4500) / 2,
			TOLERANCE,
		);
	});

	test("thresholds are counted at the same pace", () => {
		// 3800 in 16 games is a 4037 yard pace, and 950 rushing yards a 1009 yard pace
		assert.strictEqual(valueOf(metrics, "passers4000"), 1.5);
		assert.strictEqual(valueOf(metrics, "rushers1000"), 1);
	});
});

describe("stabilityMetrics", () => {
	const passer = (id: string, season: number, cmp: number, att = 400) =>
		line(id, season, { att, cmp, passYds: cmp * 11 });

	test("correlates a qualified passer with his own next season", () => {
		const lines = [
			passer("a", 2020, 280),
			passer("a", 2021, 276),
			passer("b", 2020, 240),
			passer("b", 2021, 248),
			passer("c", 2020, 260),
			passer("c", 2021, 256),
			passer("d", 2020, 90, 150),
			passer("d", 2021, 30, 150),
		];
		const estimate = stabilityMetrics(lines).stabilityCmpPct;
		assert.strictEqual(estimate?.n, 3);
		assert.isAbove(estimate?.value ?? 0, 0.95);
	});

	test("a gap year is not a pair", () => {
		const lines = [passer("a", 2020, 280), passer("a", 2022, 276)];
		assert.strictEqual(stabilityMetrics(lines).stabilityCmpPct?.n, 0);
	});

	const NOW = [1, 2, 3, 4, 5, 6, 7, 8];
	const NEXT = [2, 1, 4, 3, 6, 5, 8, 7];
	const pairsOf = (copies: number) =>
		NOW.flatMap((now, i) =>
			Array.from({ length: copies }, () => ({
				id: String(i),
				now,
				next: NEXT[i] ?? 0,
			})),
		);

	test("independent pairs give about the textbook standard error", () => {
		const normal = seeded(11);
		const pairs = Array.from({ length: 300 }, (_, i) => {
			const now = normal();
			return { id: String(i), now, next: 0.5 * now + normal() };
		});
		const estimate = clusteredCorrelation(pairs);
		const textbook = (1 - estimate.value ** 2) / Math.sqrt(pairs.length - 3);
		assert.closeTo(estimate.se, textbook, textbook / 5);
		assert.strictEqual(estimate.df, 299);
	});

	test("more pairs of the same players do not shrink the standard error", () => {
		const once = clusteredCorrelation(pairsOf(1));
		const twice = clusteredCorrelation(pairsOf(2));
		assert.strictEqual(twice.n, 16);
		assert.closeTo(twice.se, once.se, TOLERANCE);
		assert.strictEqual(twice.df, once.df);
	});
});

const playerSeason = (
	id: string,
	season: number,
	over: Partial<PlayerSeason> = {},
): PlayerSeason => ({
	season,
	id,
	group: "QB",
	age: 25,
	entrySeason: Number.NaN,
	games: 17,
	starts: 0,
	...over,
});

describe("ageMetrics", () => {
	test("starter age is weighted by starts", () => {
		const rows = [
			playerSeason("a", 2020, { age: 30, starts: 15 }),
			playerSeason("b", 2020, { age: 22, starts: 5 }),
			playerSeason("c", 2020, { age: 40, starts: 0 }),
		];
		assert.strictEqual(valueOf(ageMetrics(rows), "starterAgeQB"), 28);
	});

	test("a veteran of the first season is not a debut, a rookie is", () => {
		const rows = [
			playerSeason("vet", 2020, { entrySeason: 2015 }),
			playerSeason("rookie", 2020, { entrySeason: 2020 }),
			playerSeason("late", 2021, { entrySeason: 2019 }),
			playerSeason("next", 2021, { entrySeason: 2021 }),
		];
		assert.deepEqual(
			debuts(rows)
				.map((row) => row.id)
				.sort(),
			["next", "rookie"],
		);
	});

	test("without an entry season only the first season is in doubt", () => {
		const rows = [playerSeason("a", 2020), playerSeason("b", 2021)];
		assert.deepEqual(
			debuts(rows).map((row) => row.id),
			["b"],
		);
	});

	test("career length is player seasons per debut", () => {
		const rows = [2020, 2021, 2022].flatMap((season) => [
			playerSeason("old", season, { entrySeason: 2012 }),
			playerSeason(`r${season}`, season, { entrySeason: season }),
			playerSeason(`w${season}`, season, { entrySeason: season, group: "WR" }),
		]);
		const metrics = ageMetrics(rows);
		assert.strictEqual(valueOf(metrics, "careerSeasonsQB"), 2);
		assert.strictEqual(valueOf(metrics, "careerSeasonsWR"), 1);
	});
});

describe("draftMetrics", () => {
	const rows = [
		playerSeason("hit", 2020, { starts: 3 }),
		playerSeason("hit", 2022, { starts: 9 }),
		playerSeason("late", 2024, { starts: 16 }),
		playerSeason("bench", 2020, { starts: 7 }),
		playerSeason("other", 2025, { starts: 0 }),
	];
	const picks = [
		{ id: "hit", firstSeason: 2020, round: 1 },
		{ id: "late", firstSeason: 2020, round: 1 },
		{ id: "bench", firstSeason: 2020, round: 3 },
		{ id: "never", firstSeason: 2020, round: 6 },
		{ id: "young", firstSeason: 2023, round: 1 },
		{ id: "before", firstSeason: 2019, round: 1 },
	];
	const metrics = draftMetrics(picks, rows);

	test("a hit needs 8 starts in one of the first four seasons", () => {
		assert.strictEqual(valueOf(metrics, "draftHitRound1"), 0.5);
		assert.strictEqual(valueOf(metrics, "draftHitRound2to3"), 0);
		assert.strictEqual(valueOf(metrics, "draftHitRound4to7"), 0);
	});

	test("classes without four seasons in the data are left out", () => {
		assert.strictEqual(metrics.draftHitRound1?.n, 1);
	});
});
