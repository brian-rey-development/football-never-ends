import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { SAMPLING_TIMEOUT_MS } from "../../../../test/timeouts.ts";
import { correlation, mean, variance } from "../../../../test/harness/stats.ts";
import { DEFAULT_LEVEL } from "@fne/football";
import {
	getBudgetPrecision,
	SCOUTING_CONSTANTS,
	getDepartment,
	createLeanStore,
	createTimelineStore,
	PUBLIC_TID,
	getReportQuality,
	getSpread,
	createRatingKnowledge,
} from "@fne/football/scouting";
import { getSdContext } from "./liveEstimator.ts";
import { PLAYER } from "../../../../common/constants.ts";
import { getReportPrecision } from "../../../../common/scoutingReports.ts";
import { makeAiReports, saveWorkerState } from "../../../../test/helpers.ts";
import g from "../../../util/g.ts";
import {
	AI_TID,
	errorOf,
	makeBase,
	makeCase,
	RATING,
	SEED,
	sample,
	SEASON,
	setUpLeague,
	setSeed,
	USER_TID,
	type TestPlayer,
} from "../../../../test/scouting/testKit.ts";
import {
	makeOwnVeteran,
	makeVeteran,
} from "../../../../test/scouting/testVeterans.ts";

const NUM_SEEDS = 1000;
const PLAYERS_PER_LEAGUE = 300;
const LEAN_SAMPLES = 6000;
const SIGMAS = 3;
const MAX_SINGLE_PLAYER_R2 = 0.15;
const MIN_MANY_PLAYER_R2 = 0.7;
// The standard error of a correlation r of n pairs is (1 - r^2) / sqrt(n), of an sd it is sd / sqrt(2n), and of a mean it is sd / sqrt(n), so a check that holds fails by chance about once in 370 runs
const getCorrelationTolerance = (r: number, n: number) =>
	(SIGMAS * (1 - r ** 2)) / Math.sqrt(n);
const SD_TOLERANCE = SIGMAS / Math.sqrt(2 * LEAN_SAMPLES);
const MEAN_TOLERANCE = SIGMAS / Math.sqrt(LEAN_SAMPLES);
const NEAR_ZERO_LEAGUES = SIGMAS / Math.sqrt(NUM_SEEDS);
const NEAR_ZERO_LEANS = SIGMAS / Math.sqrt(LEAN_SAMPLES);
const SEASONS_APART = [1, 2, 3, 5];

let base: TestPlayer;
let restoreState: () => void;

beforeAll(async () => {
	restoreState = saveWorkerState();
	setUpLeague();
	base = await makeBase();
});

afterAll(() => {
	restoreState();
});

const {
	PRIOR_PRECISION,
	OWN_TEAM,
	OWN_BIAS_FACTOR,
	BIAS_SD,
	BIAS_PERSISTENCE,
} = SCOUTING_CONSTANTS;

const timelines = createTimelineStore();
const leans = createLeanStore();

const leanWeight = (p: TestPlayer, tid: number, level = DEFAULT_LEVEL) =>
	createRatingKnowledge(
		timelines,
		getSdContext(p, tid, level, "display"),
	)(RATING).leanWeight;

const prospect = (pid: number, reports: number, tid = PLAYER.UNDRAFTED) =>
	makeCase(base, {
		pid,
		tid,
		yearsInLeague: 0,
		age: 21,
		reportSeasons: reports > 0 ? [SEASON] : [],
		reportCount: reports,
	});

const report = getReportPrecision(DEFAULT_LEVEL);
const budget = getBudgetPrecision(DEFAULT_LEVEL);

describe("department lean", () => {
	test("nobody leans without evidence of their own", () => {
		assert.strictEqual(leanWeight(prospect(1, 0), USER_TID), 0);
		assert.strictEqual(leanWeight(prospect(1, 0), PUBLIC_TID), 0);
		assert.strictEqual(leanWeight(prospect(1, 3), PUBLIC_TID), 0);
	});

	test("the user's lean is the share of what it knows that its reports give", () => {
		const quality = getReportQuality(getSpread(SEED, 1, USER_TID, 0, RATING));
		assert.closeTo(
			leanWeight(prospect(1, 1), USER_TID),
			(quality * report) / (PRIOR_PRECISION + budget + quality * report),
			1e-9,
		);
		assert.isAbove(
			leanWeight(prospect(1, 3), USER_TID),
			leanWeight(prospect(1, 1), USER_TID),
		);
	});

	test("an AI team leans through its budget as well", () => {
		assert.closeTo(
			leanWeight(prospect(1, 0), AI_TID),
			budget / (PRIOR_PRECISION + budget),
			1e-9,
		);
	});

	test("an AI team leans more once its scouts have reported, and the market still does not", () => {
		const reported = {
			...prospect(1, 0),
			aiScoutingReports: makeAiReports(AI_TID, report, { season: SEASON }),
		};
		assert.isAbove(
			leanWeight(reported, AI_TID),
			leanWeight(prospect(1, 0), AI_TID),
		);
		assert.strictEqual(leanWeight(reported, PUBLIC_TID), 0);
		assert.closeTo(
			leanWeight(reported, AI_TID),
			(budget +
				report * getReportQuality(getSpread(SEED, 1, AI_TID, 0, RATING))) /
				(PRIOR_PRECISION +
					budget +
					report * getReportQuality(getSpread(SEED, 1, AI_TID, 0, RATING))),
			1e-9,
		);
	});

	test("the practice of the team's own coaches carries a smaller lean than a report of the same weight", () => {
		const own = makeCase(base, {
			pid: 1,
			tid: USER_TID,
			yearsInLeague: 0,
			age: 21,
		});
		assert.closeTo(
			leanWeight(own, USER_TID),
			(OWN_BIAS_FACTOR * OWN_TEAM) / (PRIOR_PRECISION + budget + OWN_TEAM),
			1e-9,
		);
	});

	test("a lean drifts from season to season and keeps the sd of the setting", () => {
		const seeds = sample(LEAN_SAMPLES, (seed) => seed);
		const first = seeds.map((seed) => leans.get(seed, 3, "arm", 2020));
		for (const apart of SEASONS_APART) {
			const later = seeds.map((seed) =>
				leans.get(seed, 3, "arm", 2020 + apart),
			);
			const expected = BIAS_PERSISTENCE ** apart;
			assert.closeTo(
				correlation(first, later),
				expected,
				getCorrelationTolerance(expected, LEAN_SAMPLES),
				`${apart} seasons apart`,
			);
			assert.closeTo(Math.sqrt(variance(later)) / BIAS_SD, 1, SD_TOLERANCE);
		}
		assert.closeTo(mean(first), 0, BIAS_SD * MEAN_TOLERANCE);
	});

	test("two teams, two departments and two seasons lean independently", () => {
		const seeds = sample(LEAN_SAMPLES, (seed) => seed);
		const base = seeds.map((seed) => leans.get(seed, 3, "arm", 2020));
		for (const other of [
			seeds.map((seed) => leans.get(seed, 4, "arm", 2020)),
			seeds.map((seed) => leans.get(seed, 3, "blocking", 2020)),
		]) {
			assert.isBelow(Math.abs(correlation(base, other)), NEAR_ZERO_LEANS);
		}
	});

	test("every rating but the exact one belongs to a department", () => {
		assert.strictEqual(getDepartment("thp"), "arm");
		assert.strictEqual(getDepartment("tha"), getDepartment("thv"));
		assert.notStrictEqual(getDepartment("thp"), getDepartment("pbk"));
	});
});

type Seeded = { error: number; signal: number };

// One league per seed: the error of one player's rating and what the lean predicts of it
const oneLeague = (seed: number, count: number): Seeded[] => {
	setSeed(seed);
	const weight = leanWeight(prospect(1, 1), USER_TID);
	const lean = leans.get(seed, USER_TID, getDepartment(RATING), SEASON);
	return sample(count, (pid) => ({
		error: errorOf(prospect(pid, 1), USER_TID),
		signal: weight * lean,
	}));
};

const squared = (x: number) => x * x;

describe("a rating that an injury takes back to the prior", () => {
	const INJURED_RATING = "spd";
	const LONG_HISTORY = 6;
	const SHORT_HISTORY = 3;
	const SIGNIFICANT_INJURIES = 4;

	const knowledgeAt = (p: TestPlayer, rowSeason: number) =>
		createRatingKnowledge(timelines, {
			...getSdContext(p, USER_TID, DEFAULT_LEVEL, "display"),
			rowSeason,
		})(INJURED_RATING);

	const veteran = (years: number, injured: boolean) =>
		makeVeteran(base, {
			pid: 1,
			tid: USER_TID,
			years,
			age: 29,
			injurySeasons: injured
				? Array.from({ length: SIGNIFICANT_INJURIES }, () => ({
						season: SEASON - 1,
						games: g.get("numGames"),
					}))
				: [],
		});

	test("keeps nothing of the seasons before it, whether they were few or many", () => {
		const long = knowledgeAt(veteran(LONG_HISTORY, true), SEASON - 1);
		const short = knowledgeAt(veteran(SHORT_HISTORY, true), SEASON - 1);
		assert.closeTo(long.variance, short.variance, 1e-9);
		assert.closeTo(long.leanWeight, short.leanWeight, 1e-9);
	});

	test("while without it they still count", () => {
		const long = knowledgeAt(veteran(LONG_HISTORY, false), SEASON - 1);
		const short = knowledgeAt(veteran(SHORT_HISTORY, false), SEASON - 1);
		assert.notStrictEqual(long.variance, short.variance);
		assert.notStrictEqual(long.leanWeight, short.leanWeight);
	});

	test("and the quiet season after it builds on what that one left", () => {
		const long = knowledgeAt(veteran(LONG_HISTORY, true), SEASON);
		const short = knowledgeAt(veteran(SHORT_HISTORY, true), SEASON);
		assert.closeTo(long.variance, short.variance, 1e-9);
		assert.closeTo(long.leanWeight, short.leanWeight, 1e-9);
	});
});

describe("recovering a lean", () => {
	test("one player's error says little about it, because his own error swamps it", () => {
		const rows = sample(NUM_SEEDS, (seed) => oneLeague(seed, 1)[0]!);
		const r2 = squared(
			correlation(
				rows.map((row) => row.error),
				rows.map((row) => row.signal),
			),
		);
		assert.isBelow(r2, MAX_SINGLE_PLAYER_R2);
	});

	test(
		"many players of a department show it, which is what makes it a lean",
		{ timeout: SAMPLING_TIMEOUT_MS },
		() => {
			const leagues = sample(NUM_SEEDS, (seed) =>
				oneLeague(seed, PLAYERS_PER_LEAGUE),
			);
			const r2 = squared(
				correlation(
					leagues.map((rows) => mean(rows.map((row) => row.error))),
					leagues.map((rows) => rows[0]!.signal),
				),
			);
			assert.isAbove(r2, MIN_MANY_PLAYER_R2);
		},
	);

	test(
		"the market has no lean to recover",
		{ timeout: SAMPLING_TIMEOUT_MS },
		() => {
			const errors: number[] = [];
			const signals: number[] = [];
			for (let seed = 1; seed <= NUM_SEEDS; seed++) {
				setSeed(seed);
				errors.push(
					mean(
						sample(PLAYERS_PER_LEAGUE, (pid) =>
							errorOf(prospect(pid, 3), PUBLIC_TID),
						),
					),
				);
				signals.push(leans.get(seed, USER_TID, getDepartment(RATING), SEASON));
			}
			assert.isBelow(Math.abs(correlation(errors, signals)), NEAR_ZERO_LEAGUES);
		},
	);

	test("the user's own veterans lean less than its scouted prospects", () => {
		const veteran = leanWeight(makeOwnVeteran(base, 1, 6, 28), USER_TID);
		const scouted = mean(
			sample(PLAYERS_PER_LEAGUE, (pid) =>
				leanWeight(prospect(pid, 1), USER_TID),
			),
		);
		assert.isBelow(veteran, scouted);
	});
});
