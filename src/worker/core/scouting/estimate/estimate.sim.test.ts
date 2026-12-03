import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { SAMPLING_TIMEOUT_MS } from "../../../../test/timeouts.ts";
import { PLAYER } from "../../../../common/constants.ts";
import { DEFAULT_LEVEL, MAX_LEVEL } from "@fne/football";
import {
	getUnscoutedInterval,
	computeEstimate,
	PUBLIC_TID,
	ratingSd,
	SCOUTING_CONSTANTS,
	brownian,
	getError,
	getRowKey,
	GRID_RATIO,
	GRID_TOP,
	MAX_VARIANCE_SNAP,
} from "@fne/football/scouting";
import {
	estimateRatings,
	getSdContext,
	memoizedEstimate,
} from "./liveEstimator.ts";
import {
	makeScoutingReport,
	resetG,
	withSeededRandom,
} from "../../../../test/helpers.ts";
import g from "../../../util/g.ts";
import { last } from "@fne/kernel";
import develop from "../../player/develop.ts";
import generate from "../../player/generate.ts";
import { getReportPrecision } from "../../../../common/scoutingReports.ts";
import { getZ } from "../../../../test/getZ.ts";
const SEASON = 2016;
const SEED = 987654;

// The slowest of these takes a few seconds on a loaded machine, so the default of 5 seconds is too close
const OWN_TID = 0;
const OTHER_TID = 5;
const MIN_LEVEL = 1;
const SKILL = "tha";
const MEASURABLE = "spd";
const NUM_SAMPLES = 20000;
const COVERAGE_LOW = 0.85;
const COVERAGE_HIGH = 0.95;
const MIN_SD_FOR_COVERAGE = 1.5;

// A measurable read after three reports has an sd under a point and a half, which whole number ratings can't show coverage of. Each is skipped on purpose and the test asserts the rest are wide enough, so a change that narrows another one fails and does not pass by returning early.
const TOO_NARROW = new Set(["spd, three reports"]);
const isTooNarrow = (key: string, scenario: string) =>
	TOO_NARROW.has(`${key}, ${scenario}`);
// An interval is a promise over the players of a position and not about one of them, because an estimate is brought back toward the position, so the coverage of a player whose ovr is far from it is lower and a player near it is higher. The mean over many players is what is held to the band.
const OVR_COVERAGE_PLAYERS = 120;
// The ovr sd depends on where the estimated ratings land, so one draw can move it against the trend
const OVR_SD_PLAYERS = 200;
const VARIANCE_PLAYERS = 100;
const OVR_COVERAGE_SAMPLES = 100;
const ERROR_RATIO_TOLERANCE = 0.08;

let basePlayer: ReturnType<typeof generate> & { pid: number };
const base = () => basePlayer;

type Scenario = {
	name: string;
	yearsInLeague: number;
	tid: number;
	level: number;
	reports: number;
};

const reportsFor = (s: Scenario) =>
	Array.from({ length: s.reports }, () =>
		makeScoutingReport(OWN_TID, getReportPrecision(s.level)),
	);

const withContext = (p: ReturnType<typeof base>, s: Scenario) => ({
	...p,
	tid: s.tid,
	draft: { ...p.draft, year: SEASON - s.yearsInLeague },
	scoutingReports: reportsFor(s),
});

const prospect = (name: string, reports: number, level = DEFAULT_LEVEL) => ({
	name,
	yearsInLeague: 0,
	tid: PLAYER.UNDRAFTED,
	level,
	reports,
});

const scenarios: Scenario[] = [
	prospect("unscouted prospect", 0),
	prospect("one report", 1),
	prospect("two reports", 2),
	prospect("three reports", 3),
	{
		name: "3rd-year other team",
		yearsInLeague: 3,
		tid: OTHER_TID,
		level: DEFAULT_LEVEL,
		reports: 0,
	},
	{
		name: "6-year vet own team",
		yearsInLeague: 6,
		tid: OWN_TID,
		level: DEFAULT_LEVEL,
		reports: 0,
	},
];

// How much scouts agree on a rating differs by rating and by player, and so does the worth of a report. Averaging the precision over many players gives what a report is worth on average, which is what its nominal precision stands for.
const NUM_QUALITY_PLAYERS = 400;

const sdFor = (scenario: Scenario, key: string) => {
	let precision = 0;
	for (let pid = 1; pid <= NUM_QUALITY_PLAYERS; pid++) {
		const sd = ratingSd(
			memoizedEstimate.caches.timelines,
			key,
			getSdContext(
				{ ...withContext(base(), scenario), pid },
				OWN_TID,
				scenario.level,
				"display",
			),
		);
		precision += 1 / sd ** 2;
	}
	return 1 / Math.sqrt(precision / NUM_QUALITY_PLAYERS);
};

beforeAll(async () => {
	resetG();
	g.setWithoutSavingToDB("season", SEASON);
	g.setWithoutSavingToDB("lid", 1);
	const p = await withSeededRandom(SEED, () => {
		const generated = generate(PLAYER.UNDRAFTED, 21, SEASON, false);
		develop(generated, 0);
		return generated;
	});
	basePlayer = { ...p, pid: 1 };
});

describe("scouting estimates", () => {
	test("sd and ovr sd fall at every step of what a team knows about a player", () => {
		const p = base();
		const ovrSd = (s: Scenario) => {
			let total = 0;
			for (let pid = 0; pid < OVR_SD_PLAYERS; pid++) {
				const q = { ...withContext(p, s), pid };
				total += estimateRatings(q, last(p.ratings), OWN_TID, s.level, {
					purpose: "display",
				}).ovrSd!;
			}
			return total / OVR_SD_PLAYERS;
		};
		const chains = [
			[0, 1, 2, 3],
			[4, 5],
		].map((indexes) => indexes.map((i) => scenarios[i]!));
		for (const chain of chains) {
			for (const measure of [ovrSd, (s: Scenario) => sdFor(s, SKILL)]) {
				const sds = chain.map(measure);
				for (let i = 1; i < sds.length; i++) {
					assert.isBelow(sds[i]!, sds[i - 1]!);
				}
			}
		}
	});

	test("is deterministic and differs by perspective team", () => {
		const p = withContext(base(), scenarios[0]!);
		const row = last(p.ratings);
		// Uncached, since estimateRatings would return the same cached object twice
		const context = getSdContext(p, OWN_TID, DEFAULT_LEVEL, "display");
		const a = computeEstimate(
			memoizedEstimate.caches,
			p,
			row,
			OWN_TID,
			{},
			context,
		);
		const b = computeEstimate(
			memoizedEstimate.caches,
			p,
			row,
			OWN_TID,
			{},
			context,
		);
		assert.deepStrictEqual(a, b);

		const other = estimateRatings(p, row, OTHER_TID, DEFAULT_LEVEL, {
			purpose: "display",
		});
		assert.notDeepEqual(a.ratings, other.ratings);
	});

	test("sd shrinks as knowledge grows, with diminishing returns per report", () => {
		const skill = scenarios.map((s) => sdFor(s, SKILL));
		const [unscouted, one, two, three] = skill as [
			number,
			number,
			number,
			number,
		];
		assert.isAbove(unscouted, 9);
		assert.isBelow(unscouted, 10.1);
		assert.isAbove(one, 5.5);
		assert.isBelow(one, 6.5);
		assert.isAbove(three, 3.7);
		assert.isBelow(three, 4.3);
		assert.isBelow(one, unscouted);
		assert.isBelow(two, one);
		assert.isBelow(three, two);
		assert.isBelow(two - three, one - two);
		assert.isBelow(one - two, unscouted - one);
		assert.isAbove(skill[5]!, 1.4);
		assert.isBelow(skill[5]!, 2.1);
	});

	test("better scouts make a report worth more", () => {
		const at = (level: number) => sdFor({ ...scenarios[1]!, level }, SKILL);
		assert.isBelow(at(MAX_LEVEL), at(DEFAULT_LEVEL));
		assert.isBelow(at(DEFAULT_LEVEL), at(MIN_LEVEL));
	});

	test("height is exact", () => {
		const p = withContext(base(), scenarios[0]!);
		const row = last(p.ratings);
		const est = estimateRatings(p, row, OWN_TID, MIN_LEVEL, {
			purpose: "display",
		});
		assert.strictEqual(est.sds.hgt, 0);
		assert.strictEqual(est.ratings.hgt, row.hgt);
	});

	test("estimates stay inside 0-100", () => {
		const p = withContext(base(), scenarios[0]!);
		for (const truth of [0, 1, 99, 100]) {
			const row = { ...last(p.ratings), [SKILL]: truth, [MEASURABLE]: truth };
			for (let pid = 0; pid < 500; pid++) {
				const est = estimateRatings({ ...p, pid }, row, OWN_TID, MIN_LEVEL, {
					purpose: "display",
				});
				for (const value of Object.values(est.ratings)) {
					assert.isAtLeast(value, 0);
					assert.isAtMost(value, 100);
					assert.strictEqual(value, Math.round(value));
				}
				assert.isAtLeast(est.ovr, 0);
				assert.isAtMost(est.ovr, 100);
				assert.isAtLeast(est.pot, 0);
				assert.isAtMost(est.pot, 100);
			}
		}
	});

	test(
		"average error tracks the sd, so a better-known player is read more accurately",
		{ timeout: SAMPLING_TIMEOUT_MS },
		() => {
			const p = base();
			const row = { ...last(p.ratings), [SKILL]: 50 };
			const meanError = (s: Scenario) => {
				let total = 0;
				for (let pid = 0; pid < NUM_SAMPLES; pid++) {
					const q = { ...withContext(p, s), pid };
					const est = estimateRatings(q, row, OWN_TID, s.level, {
						purpose: "display",
						ovrs: false,
						intervals: false,
					});
					total += Math.abs(est.ratings[SKILL]! - 50);
				}
				return total / NUM_SAMPLES;
			};
			const unscouted = scenarios[0]!;
			const threeReports = scenarios[3]!;
			const expectedRatio =
				sdFor(threeReports, SKILL) / sdFor(unscouted, SKILL);
			assert.closeTo(
				meanError(threeReports) / meanError(unscouted),
				expectedRatio,
				ERROR_RATIO_TOLERANCE,
			);
		},
	);

	test("ratings are exact in god mode", () => {
		g.setWithoutSavingToDB("godMode", true);
		try {
			const p = withContext(base(), scenarios[0]!);
			const row = last(p.ratings);
			const est = estimateRatings(p, row, OWN_TID, MIN_LEVEL, {
				purpose: "display",
			});
			assert.strictEqual(est.ovr, row.ovr);
			assert.strictEqual(
				est.ratings[SKILL],
				(row as unknown as Record<string, number>)[SKILL],
			);
			assert.strictEqual(est.sds[SKILL], 0);
		} finally {
			g.setWithoutSavingToDB("godMode", false);
		}
	});

	test("different league seeds draw different, unrelated errors", () => {
		const p = base();
		const draws = (seed: number) =>
			Array.from({ length: NUM_SAMPLES }, (_, pid) =>
				getZ({ ...p, pid }, OWN_TID, SKILL, SEASON, seed),
			);
		const a = draws(SEED);
		const b = draws(SEED + 1);
		assert.notDeepEqual(a, b);
		const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
		const corr =
			(mean(a.map((x, i) => x * b[i]!)) - mean(a) * mean(b)) /
			(Math.sqrt(mean(a.map((x) => x * x))) *
				Math.sqrt(mean(b.map((x) => x * x))));
		assert.closeTo(corr, 0, 0.03);
	});

	test("draws for different players, teams and ratings are unrelated", () => {
		const p = base();
		const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
		const series = [
			(pid: number) => getZ({ ...p, pid }, OWN_TID, SKILL, SEASON, SEED),
			(pid: number) => getZ({ ...p, pid }, OTHER_TID, SKILL, SEASON, SEED),
			(pid: number) => getZ({ ...p, pid }, OWN_TID, MEASURABLE, SEASON, SEED),
			(pid: number) =>
				getZ({ ...p, pid: pid + 1 }, OWN_TID, SKILL, SEASON, SEED),
		].map((draw) => Array.from({ length: NUM_SAMPLES }, (_, pid) => draw(pid)));
		for (const [i, a] of series.entries()) {
			assert.closeTo(mean(a.map((x) => x * x)), 1, 0.05);
			for (const b of series.slice(i + 1)) {
				assert.closeTo(mean(a.map((x, k) => x * b[k]!)), 0, 0.03);
			}
		}
	});

	test("hashed z behaves like a standard normal", () => {
		const p = base();
		let inside = 0;
		let sum = 0;
		for (let pid = 0; pid < NUM_SAMPLES; pid++) {
			const z = getZ({ ...p, pid }, OWN_TID, SKILL, SEASON, SEED);
			sum += z;
			if (Math.abs(z) <= SCOUTING_CONSTANTS.Z_90) {
				inside += 1;
			}
		}
		assert.isAbove(inside / NUM_SAMPLES, COVERAGE_LOW);
		assert.isBelow(inside / NUM_SAMPLES, COVERAGE_HIGH);
		assert.closeTo(sum / NUM_SAMPLES, 0, 0.03);
	});

	// Ratings are integers, so below about 1.5 sd the 90% interval cannot be hit on the nose (errors of 0, 1 or 2 only), which is why those cases are left out
	describe("90% interval coverage of ratings", () => {
		const coverage = (s: Scenario, key: string) => {
			const p = base();
			const row = { ...last(p.ratings), [key]: 50 };
			let hits = 0;
			for (let pid = 0; pid < NUM_SAMPLES; pid++) {
				const q = { ...withContext(p, s), pid };
				const est = estimateRatings(q, row, OWN_TID, s.level, {
					purpose: "display",
					ovrs: false,
					intervals: false,
				});
				const half = SCOUTING_CONSTANTS.Z_90 * est.sds[key]!;
				if (Math.abs(est.ratings[key]! - 50) <= half) {
					hits += 1;
				}
			}
			return hits / NUM_SAMPLES;
		};

		test("every case left out is narrower than whole number ratings can show", () => {
			const left: string[] = [];
			for (const s of scenarios.slice(0, 5)) {
				for (const key of [SKILL, MEASURABLE]) {
					if (isTooNarrow(key, s.name)) {
						assert.isBelow(
							sdFor(s, key),
							MIN_SD_FOR_COVERAGE,
							`${key}, ${s.name}`,
						);
						left.push(`${key}, ${s.name}`);
					}
				}
			}
			assert.sameMembers(left, [...TOO_NARROW]);
		});

		for (const s of scenarios.slice(0, 5)) {
			for (const key of [SKILL, MEASURABLE]) {
				test.skipIf(isTooNarrow(key, s.name))(`${key}, ${s.name}`, () => {
					assert.isAtLeast(
						sdFor(s, key),
						MIN_SD_FOR_COVERAGE,
						"too small for a whole number rating to show coverage",
					);
					const result = coverage(s, key);
					assert.isAbove(result, COVERAGE_LOW);
					assert.isBelow(result, COVERAGE_HIGH);
				});
			}
		}
	});

	test("ovr interval covers the true ovr about 90% of the time", async () => {
		const s = scenarios[0]!;
		const coverages: number[] = [];
		await withSeededRandom(SEED, () => {
			for (let k = 0; k < OVR_COVERAGE_PLAYERS; k++) {
				const generated = generate(PLAYER.UNDRAFTED, 21, SEASON, false);
				develop(generated, 0);
				const row = last(generated.ratings);
				let hits = 0;
				for (let pid = 0; pid < OVR_COVERAGE_SAMPLES; pid++) {
					const q = {
						...withContext({ ...generated, pid }, s),
						pid,
					};
					const est = estimateRatings(q, row, OWN_TID, s.level, {
						purpose: "display",
						ovrs: false,
					});
					const [low, high] = est.ovrRange!;
					if (row.ovr >= low && row.ovr <= high) {
						hits += 1;
					}
				}
				coverages.push(hits / OVR_COVERAGE_SAMPLES);
			}
		});
		const mean = coverages.reduce((sum, c) => sum + c, 0) / coverages.length;
		assert.isAbove(mean, COVERAGE_LOW);
		assert.isBelow(mean, COVERAGE_HIGH);
	}, 60000);

	test("the ovr estimate never exceeds the pot estimate, with or without seeing potential", () => {
		const p = base();
		for (let pid = 0; pid < NUM_SAMPLES / 10; pid++) {
			for (const tid of [OWN_TID, OTHER_TID]) {
				const est = estimateRatings(
					withContext({ ...p, pid }, scenarios[0]!),
					last(p.ratings),
					tid,
					DEFAULT_LEVEL,
					{ purpose: "display", ovrs: false },
				);
				assert.isAtMost(est.ovr, est.pot);
			}
		}
	});

	test("a player whose ratings are near the cap still has an uncertain ovr", () => {
		const p = base();
		const row = { ...last(p.ratings) } as unknown as Record<string, number>;
		for (const key of Object.keys(row)) {
			if (typeof row[key] === "number" && ["tha", "thp", "thv"].includes(key)) {
				row[key] = 99;
			}
		}
		const est = estimateRatings(
			withContext(p, scenarios[0]!),
			row as never,
			OWN_TID,
			DEFAULT_LEVEL,
			{ purpose: "display" },
		);
		assert.isAbove(est.ovrSd!, 0);
	});

	test("the interval shown on the finances page is the one an unscouted prospect gets, and a budget under the default never widens it", () => {
		for (const level of [MIN_LEVEL, DEFAULT_LEVEL, MAX_LEVEL]) {
			const sd = ratingSd(memoizedEstimate.caches.timelines, SKILL, {
				scoutingLevel: level,
				lid: g.get("lid"),
				playerKey: 1,
				season: SEASON,
				rowSeason: SEASON,
				ownTeam: false,
				reportPrecision: 0,
				errorTid: PUBLIC_TID,
				biasTid: PUBLIC_TID,
				aiPotential: false,
				potVisible: true,
				ownSeasons: "",
				reportHistory: "",
				injuryHistory: "",
				playShares: "",
				bornYear: SEASON - 21,
				draftYear: SEASON,
				seed: SEED,
			});
			assert.closeTo(
				getUnscoutedInterval(level),
				SCOUTING_CONSTANTS.Z_90 * sd,
				1e-9,
			);
		}
		assert.strictEqual(
			getUnscoutedInterval(MIN_LEVEL),
			getUnscoutedInterval(DEFAULT_LEVEL),
		);
		assert.isAbove(
			getUnscoutedInterval(DEFAULT_LEVEL),
			getUnscoutedInterval(MAX_LEVEL),
		);
	});

	test("sd only shrinks as a team learns more about a player", () => {
		const sds = scenarios.slice(0, 4).map((s) => sdFor(s, SKILL));
		for (let i = 1; i < sds.length; i++) {
			assert.isBelow(sds[i]!, sds[i - 1]!);
		}
		assert.isBelow(sdFor(scenarios[5]!, SKILL), sdFor(scenarios[4]!, SKILL));
		assert.isBelow(
			sdFor(prospect("max level", 0, MAX_LEVEL), SKILL),
			sdFor(prospect("min level", 0, MIN_LEVEL), SKILL),
		);
	});
});

describe("multi-team mode", () => {
	const SECOND_USER_TID = 1;
	const estimateFor = (tid: number) => {
		const p = withContext(base(), prospect("unscouted prospect", 0));
		return estimateRatings(p, last(p.ratings), tid, DEFAULT_LEVEL, {
			purpose: "display",
		});
	};

	beforeAll(() => {
		g.setWithoutSavingToDB("userTids", [OWN_TID, SECOND_USER_TID]);
	});

	afterAll(() => {
		g.setWithoutSavingToDB("userTids", [OWN_TID]);
	});

	test("scouting has no meaning with several user teams, so every team sees the truth", () => {
		const row = last(base().ratings);
		for (const tid of [OWN_TID, SECOND_USER_TID, OTHER_TID]) {
			const est = estimateFor(tid);
			assert.strictEqual(est.ovr, row.ovr);
			assert.strictEqual(est.pot, row.pot);
			assert.strictEqual(est.ovrSd, 0);
			assert.strictEqual(est.sds[SKILL], 0);
		}
	});

	test("one user team puts the uncertainty back", () => {
		g.setWithoutSavingToDB("userTids", [OWN_TID]);
		try {
			assert.isAbove(estimateFor(OWN_TID).ovrSd!, 0);
		} finally {
			g.setWithoutSavingToDB("userTids", [OWN_TID, SECOND_USER_TID]);
		}
	});
});

describe("nested error", () => {
	const NUM_DRAWS = 20000;
	const VARIANCES = [0.1, 1, 3, 15.6, 40, 87, 99];
	const LEAF_NEIGHBOR = 1.00001;
	const MAX_SNAP = 0.003;
	const BOUNDARY_STEP = 1e-4;
	const MAX_BOUNDARY_GAP = 1;
	const MOMENT_TOLERANCE = 0.05;
	const SIGMAS = 4;
	const MIN_ATTACK_RATIO = 1.5;
	const BASE_MULTIPLIER = 0x9e3779b1;
	const hashes = Array.from(
		{ length: NUM_DRAWS },
		(_, i) => Math.imul(i + 1, BASE_MULTIPLIER) >>> 0,
	);
	const moments = (v1: number, v2: number) => {
		let var1 = 0;
		let var2 = 0;
		let cov = 0;
		for (const base of hashes) {
			const a = brownian(base, v1);
			const b = brownian(base, v2);
			var1 += a * a;
			var2 += b * b;
			cov += a * b;
		}
		return {
			var1: var1 / NUM_DRAWS,
			var2: var2 / NUM_DRAWS,
			cov: cov / NUM_DRAWS,
		};
	};

	test("error at variance v has variance v, and two errors covary by the smaller variance", () => {
		for (const [i, v1] of VARIANCES.entries()) {
			for (const v2 of VARIANCES.slice(i)) {
				const { var1, var2, cov } = moments(v1, v2);
				assert.closeTo(var1 / v1, 1, MOMENT_TOLERANCE);
				assert.closeTo(var2 / v2, 1, MOMENT_TOLERANCE);
				// The sample covariance of two normals has sd sqrt(v1 * v2 * 2 / n) at most, so the bound follows the variances
				assert.closeTo(
					cov,
					Math.min(v1, v2),
					SIGMAS * Math.sqrt((2 * v1 * v2) / NUM_DRAWS),
				);
			}
		}
	});

	test("two variances in one leaf get the same value, so they covary by their common variance and no more", () => {
		for (const variance of VARIANCES) {
			const close = variance * LEAF_NEIGHBOR;
			const { var1, var2, cov } = moments(variance, close);
			assert.strictEqual(var1, var2);
			assert.strictEqual(cov, var1);
			assert.closeTo(cov / variance, 1, MOMENT_TOLERANCE);
		}
	});

	test("a variance moves by at most a third of a percent when snapped to a leaf", () => {
		assert.isAtMost(MAX_VARIANCE_SNAP, MAX_SNAP);
	});

	test("edges of the grid", () => {
		assert.strictEqual(brownian(hashes[0]!, 0), 0);
		assert.strictEqual(brownian(hashes[0]!, -1), 0);
		const cellFloor = GRID_TOP * GRID_RATIO ** 2;
		const bottomCell = (GRID_TOP * GRID_RATIO ** 6) / 4;
		for (const variance of [GRID_TOP, cellFloor, bottomCell]) {
			const { var1 } = moments(variance, variance);
			assert.closeTo(var1 / variance, 1, MOMENT_TOLERANCE);
		}
	});

	test("the path is continuous across the boundary between two cells", () => {
		const boundary = GRID_TOP * GRID_RATIO;
		let squares = 0;
		for (const base of hashes) {
			const gap =
				brownian(base, boundary * (1 + BOUNDARY_STEP)) -
				brownian(base, boundary * (1 - BOUNDARY_STEP));
			squares += gap ** 2;
		}
		assert.isBelow(squares / NUM_DRAWS, MAX_BOUNDARY_GAP);
	});

	test("a variance above the top of the grid is refused", () => {
		assert.throws(() => brownian(hashes[0]!, 1000), RangeError);
	});

	test(
		"two readings of one player at different precision can't be solved for the truth",
		{ timeout: SAMPLING_TIMEOUT_MS },
		() => {
			const row = { ...last(base().ratings), [SKILL]: 50 };
			const unscouted = scenarios[0]!;
			const scouted = scenarios[3]!;
			const sdA = sdFor(unscouted, SKILL);
			const sdB = sdFor(scouted, SKILL);
			let attackSquares = 0;
			let betterSquares = 0;
			for (let pid = 0; pid < NUM_SAMPLES; pid++) {
				const read = (s: Scenario) =>
					estimateRatings(
						{ ...withContext(base(), s), pid },
						row,
						OWN_TID,
						s.level,
						{ purpose: "display", ovrs: false, intervals: false },
					).ratings[SKILL]!;
				const a = read(unscouted);
				const b = read(scouted);
				const extrapolated = (b * sdA - a * sdB) / (sdA - sdB);
				attackSquares += (extrapolated - 50) ** 2;
				betterSquares += (b - 50) ** 2;
			}
			assert.isAbove(
				Math.sqrt(attackSquares / NUM_SAMPLES),
				MIN_ATTACK_RATIO * Math.sqrt(betterSquares / NUM_SAMPLES),
			);
		},
	);
});

describe("the largest variance", () => {
	test("the grid covers the variance of a team that knows nothing", () => {
		assert.isAtMost(1 / SCOUTING_CONSTANTS.PRIOR_PRECISION, GRID_TOP);
	});

	test("no position, level or player makes the potential error ask for a variance the grid does not have", () => {
		const p = withContext(base(), scenarios[0]!);
		const row = last(p.ratings);
		for (const pos of Object.keys(row.ovrs!)) {
			for (const level of [MIN_LEVEL, DEFAULT_LEVEL, MAX_LEVEL]) {
				for (let pid = 0; pid < VARIANCE_PLAYERS; pid++) {
					const est = estimateRatings(
						{ ...p, pid },
						{ ...row, pos },
						OTHER_TID,
						level,
						{ purpose: "ai" },
					);
					assert.isTrue(Number.isFinite(est.potSd));
				}
			}
		}
	});

	test("an imported report with a precision that is not a positive number is ignored", () => {
		const p = withContext(base(), scenarios[0]!);
		const row = last(p.ratings);
		const without = estimateRatings(p, row, OWN_TID, DEFAULT_LEVEL, {
			purpose: "display",
		});
		for (const precision of [Number.NaN, -1, 0, Infinity, -Infinity]) {
			const q = {
				...p,
				scoutingReports: [makeScoutingReport(OWN_TID, precision)],
			};
			const est = estimateRatings(q, row, OWN_TID, DEFAULT_LEVEL, {
				purpose: "display",
			});
			assert.deepStrictEqual(est.ratings, without.ratings);
			assert.isFalse(est.potVisible);
		}
	});
});

describe("the cap on an error", () => {
	const SAMPLES = 40000;
	const VARIANCE = 25;
	const INTEGRATION_STEPS = 60000;
	const INTEGRATION_RANGE = 12;
	const VARIANCE_SHARE = 0.995;
	const VARIANCE_SHARE_TOLERANCE = 0.0005;
	const EMPIRICAL_TOLERANCE = 0.03;

	// E[min(Z ** 2, Z_CAP ** 2)] for a standard normal Z, by the midpoint rule
	const cappedVarianceShare = () => {
		const { Z_CAP } = SCOUTING_CONSTANTS;
		const step = (2 * INTEGRATION_RANGE) / INTEGRATION_STEPS;
		let total = 0;
		for (let i = 0; i < INTEGRATION_STEPS; i++) {
			const z = -INTEGRATION_RANGE + (i + 0.5) * step;
			const density = Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);
			total += Math.min(z * z, Z_CAP ** 2) * density * step;
		}
		return total;
	};

	test("clamping at Z_CAP sds leaves about 0.995 of the variance", () => {
		assert.closeTo(
			cappedVarianceShare(),
			VARIANCE_SHARE,
			VARIANCE_SHARE_TOLERANCE,
		);
	});

	test("an error stays inside the cap and has about that share of its variance", () => {
		const limit = SCOUTING_CONSTANTS.Z_CAP * Math.sqrt(VARIANCE);
		let squares = 0;
		for (let pid = 0; pid < SAMPLES; pid++) {
			const error = getError(
				{ ...base(), pid },
				OWN_TID,
				SKILL,
				getRowKey({ season: SEASON }),
				SEED,
				VARIANCE,
			);
			assert.isAtMost(Math.abs(error), limit);
			squares += error ** 2;
		}
		assert.closeTo(
			squares / SAMPLES / VARIANCE,
			VARIANCE_SHARE,
			EMPIRICAL_TOLERANCE,
		);
	});
});

describe("injury rows", () => {
	const INJURY_DROP = 5;
	const PLAYERS = 2000;
	const WELL_SCOUTED = 3;
	const MAX_LEAKED_SHARE = 0.2;

	const leakedShare = (scenario: Scenario) => {
		const row = { ...last(base().ratings), [SKILL]: 60 };
		const injured = { ...row, [SKILL]: 60 - INJURY_DROP, injuryIndex: 0 };
		let leaked = 0;
		for (let pid = 0; pid < PLAYERS; pid++) {
			const p = { ...withContext(base(), scenario), pid };
			const read = (r: typeof row) =>
				estimateRatings(p, r, OWN_TID, scenario.level, {
					purpose: "display",
					ovrs: false,
					intervals: false,
				}).ratings[SKILL]!;
			if (read(row) - read(injured) === INJURY_DROP) {
				leaked += 1;
			}
		}
		return leaked / PLAYERS;
	};

	test("the difference between two rows of one season does not show the true drop for a player nobody scouted", () => {
		assert.isBelow(leakedShare(scenarios[0]!), MAX_LEAKED_SHARE);
	});

	test("nor for a well-scouted outside player, whose drop is only attenuated", () => {
		assert.isBelow(leakedShare(scenarios[WELL_SCOUTED]!), MAX_LEAKED_SHARE);
	});
});
