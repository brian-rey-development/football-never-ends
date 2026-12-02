import { assert, describe, test } from "vitest";
import type {
	GameTuple,
	ScorecardData,
} from "../../src/test/harness/scorecardData.ts";
import {
	COHORT_WARMUP,
	METRICS,
	SETTLED_WARMUP,
	type Estimates,
} from "./scorecardMetrics.ts";
import {
	combineLeagues,
	compare,
	fitMargin,
	measureLeague,
	toLeagueTables,
	type SimRun,
} from "./scorecardSim.ts";

const regular = (
	home: number,
	away: number,
	margin: number,
	gap: number,
	season = 2016,
): GameTuple => [season, 0, home, away, 20 + margin, 20, 50 + gap, 50];

describe("fitMargin", () => {
	test("recovers the home edge and the points per rating point", () => {
		const games = [-10, -5, 0, 5, 10].map((gap) =>
			regular(0, 1, 2 + 0.5 * gap, gap),
		);
		const fit = fitMargin(games);
		assert.closeTo(fit.slope, 0.5, 1e-9);
		assert.closeTo(fit.intercept, 2, 1e-9);
	});

	test("playoff games are not part of the fit", () => {
		const playoff: GameTuple = [2016, 1, 0, 1, 60, 0, 51, 50];
		const games = [regular(0, 1, 3, 10), regular(1, 0, -3, -10)];
		assert.closeTo(fitMargin([...games, playoff]).slope, 0.3, 1e-9);
	});
});

const data: ScorecardData = {
	games: [
		regular(0, 1, 7, 10),
		[2016, 1, 2, 3, 24, 20, 55, 50],
		[2016, 1, 0, 2, 17, 21, 60, 55],
		regular(0, 1, 3, 4, 2017),
	],
	players: [
		[10, 1990, 2012, 1, "QB"],
		[11, 1994, 2016, 3, "CB"],
		[12, 1994, 2016, 6, "K"],
		[13, 1993, 2015, 0, "WR"],
	],
	playerSeasons: [
		[10, 2016, "QB", 17, 17],
		[11, 2017, "CB", 12, 9],
	],
	statLines: [[10, 2016, 500, 320, 4000, 28, 30, 90, 0, 0]],
};

const teamSeason = (season: number, tid: number, wonTitle = false) => ({
	season,
	tid,
	won: 9,
	lost: 8,
	tied: 0,
	madePlayoffs: tid !== 1,
	wonTitle,
});

const run: SimRun = {
	seed: 1,
	teamSeasons: [
		teamSeason(2016, 0),
		teamSeason(2016, 1),
		teamSeason(2016, 2, true),
		teamSeason(2016, 3),
		teamSeason(2017, 0),
	],
	scorecard: data,
};

describe("toLeagueTables", () => {
	const tables = toLeagueTables(run, { intercept: 1, slope: 0.5 }, 2016);

	test("the last playoff game of a season is its final", () => {
		assert.deepEqual(
			tables.teamSeasons.filter((row) => row.finalist).map((row) => row.team),
			["0", "2"],
		);
	});

	test("the posted margin comes from the rating gap", () => {
		assert.deepInclude(tables.games[0], { home: "0", away: "1", posted: 6 });
		assert.lengthOf(tables.games, 2);
	});

	test("a player's first season is the one after his draft", () => {
		assert.deepInclude(tables.playerSeasons[1], {
			id: "11",
			group: "DB",
			age: 23,
			entrySeason: 2017,
		});
	});

	test("kickers, undrafted players and picks from before the league are not draft picks", () => {
		assert.deepEqual(tables.draftPicks, [
			{ id: "11", firstSeason: 2017, round: 3 },
		]);
	});

	test("a later first season drops the earlier rows", () => {
		const later = toLeagueTables(run, { intercept: 1, slope: 0.5 }, 2017);
		assert.lengthOf(later.teamSeasons, 1);
		assert.lengthOf(later.statLines, 0);
		assert.deepEqual(
			later.draftPicks.map((pick) => pick.id),
			["11"],
		);
	});

	test("a result file without scorecard rows says how to get them", () => {
		const old = { ...run, scorecard: undefined };
		assert.throws(() => toLeagueTables(old, { intercept: 0, slope: 0 }, 2016));
	});
});

describe("measureLeague", () => {
	const FIRST = 2016;
	const SETTLED = FIRST + SETTLED_WARMUP;
	const COHORT = FIRST + COHORT_WARMUP;
	const starter = (season: number, born: number): ScorecardData => ({
		games: [],
		players: [[season, born, 2010, 1, "QB"]],
		playerSeasons: [[season, season, "QB", 17, 17]],
		statLines: [],
	});
	const league: SimRun = {
		seed: 1,
		teamSeasons: [],
		scorecard: {
			games: [
				regular(0, 1, 30, 0, FIRST),
				regular(0, 1, 3, 0, SETTLED),
				regular(0, 1, 30, 0, COHORT),
			],
			players: [FIRST, SETTLED, COHORT].flatMap(
				(season, i) => starter(season, season - 40 + 10 * i).players,
			),
			playerSeasons: [FIRST, SETTLED, COHORT].flatMap(
				(season) => starter(season, 0).playerSeasons,
			),
			statLines: [],
		},
	};
	const measured = measureLeague(league, { intercept: 0, slope: 0 }, FIRST);

	test("a row is read after its own warmup", () => {
		// The blowout of the first season is left out, the one of season eleven is not
		assert.strictEqual(measured.blowoutShare?.value, 0.5);
		// Starters are 40, 30 and 20 years old, and only the last is past the cohort warmup
		assert.strictEqual(measured.starterAgeQB?.value, 20);
	});

	test("every row of the table names its warmup", () => {
		const warmupOf = (key: string) =>
			METRICS.find((metric) => metric.key === key)?.warmup;
		assert.strictEqual(warmupOf("careerSeasonsF7"), COHORT_WARMUP);
		assert.strictEqual(warmupOf("draftHitRound1"), SETTLED_WARMUP);
		assert.strictEqual(warmupOf("teamStrengthSd"), SETTLED_WARMUP);
	});
});

const KEY = METRICS[0]?.key ?? "";
const estimates = (value: number, se = 0.5, df = 9): Estimates => ({
	[KEY]: { value, se, n: df + 1, df },
});

describe("combineLeagues", () => {
	test("the standard error is the spread between leagues", () => {
		const combined = combineLeagues([2, 3, 4].map((v) => estimates(v)));
		assert.strictEqual(combined[KEY]?.value, 3);
		assert.closeTo(combined[KEY]?.se ?? 0, 1 / Math.sqrt(3), 1e-9);
		assert.strictEqual(combined[KEY]?.df, 2);
	});

	test("one league keeps its own standard error", () => {
		const alone = combineLeagues([estimates(2)])[KEY];
		assert.strictEqual(alone?.se, 0.5);
		assert.strictEqual(alone?.df, 9);
	});
});

describe("compare", () => {
	const statusFor = (sim: number) =>
		compare(estimates(sim, 0.3), estimates(3, 0.4))[0]?.status;

	test("a gap within the noise of both sides is on target", () => {
		assert.strictEqual(statusFor(3.9), "ok");
	});

	test("a larger gap is named by its direction", () => {
		assert.strictEqual(statusFor(1.9), "low");
		assert.strictEqual(statusFor(4.1), "high");
	});

	test("a metric the sim could not measure is not a pass", () => {
		const row = compare({}, estimates(3, 0.4))[0];
		assert.strictEqual(row?.status, "n/a");
		// 2.262 is the 95 percent point of t with the 9 degrees of freedom of the NFL side
		assert.closeTo(row?.nflHigh ?? 0, 3 + 2.262 * 0.4, 1e-9);
	});

	test("six leagues need a wider gap than many do", () => {
		// The gap is 2.3 standard errors of the difference, which is past 1.96 but not past the 2.57 of five degrees of freedom
		const gap = 2.3 * Math.hypot(0.4, 0.02);
		const few = compare(estimates(3 + gap, 0.4, 5), estimates(3, 0.02, 23))[0];
		const many = compare(
			estimates(3 + gap, 0.4, 500),
			estimates(3, 0.02, 23),
		)[0];
		assert.strictEqual(few?.status, "ok");
		assert.closeTo(few?.df ?? 0, 5, 0.1);
		assert.closeTo(few?.critical ?? 0, 2.571, 0.01);
		assert.strictEqual(many?.status, "high");
	});

	test("a posted line row is shown without a verdict", () => {
		const key = "postedExpectedMarginSd";
		const side = (value: number): Estimates => ({
			[key]: { value, se: 0.1, n: 6, df: 5 },
		});
		const row = compare(side(3), side(9)).find((r) => r.key === key);
		assert.strictEqual(row?.status, "info");
		assert.strictEqual(row?.sim, 3);
	});
});
