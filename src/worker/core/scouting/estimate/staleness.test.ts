import { afterAll, assert, beforeAll, describe, test } from "vitest";
import {
	correlation,
	covariance,
	variance,
} from "../../../../test/harness/stats.ts";
import { PLAYER } from "../../../../common/constants.ts";
import { RATINGS } from "@fne/football";
import { PUBLIC_TID } from "@fne/football/scouting";
import { saveWorkerState } from "../../../../test/helpers.ts";
import {
	coverage,
	errorOf,
	estimateFor,
	makeBase,
	makeCase,
	marketErrorOf,
	OTHER_TID,
	rowOf,
	RATING,
	sample,
	SEASON,
	setUpLeague,
	USER_TID,
	type TestPlayer,
} from "../../../../test/scouting/testKit.ts";

const NUM_PLAYERS = 3000;
const SIGMAS = 3;
const NOMINAL_COVERAGE = 0.9;

// Three standard errors of a share of NUM_PLAYERS players and of a correlation of that many pairs, so a check that holds fails by chance about once in 370 runs
const COVERAGE_TOLERANCE =
	SIGMAS * Math.sqrt((NOMINAL_COVERAGE * (1 - NOMINAL_COVERAGE)) / NUM_PLAYERS);
const COVERAGE_LOW = NOMINAL_COVERAGE - COVERAGE_TOLERANCE;
const COVERAGE_HIGH = NOMINAL_COVERAGE + COVERAGE_TOLERANCE;
const NEAR_ZERO = SIGMAS / Math.sqrt(NUM_PLAYERS);
const NESTING_TOLERANCE = 0.06;
const UNSCOUTED_CHECKS = 60;
const CHANGE_SD = 8;
const HURT_GAMES = 30;
const LARGE_DROP = 25;
const YEARS_STALE = [0, 1, 2, 4, 8];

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

const veteran = (pid: number, reportSeasons: number[], count = 1) =>
	makeCase(base, {
		pid,
		yearsInLeague: 9,
		age: 30,
		reportSeasons,
		reportCount: count,
	});

const sdOf = (p: TestPlayer) => estimateFor(p, USER_TID).sds[RATING]!;

describe("staleness as process noise", () => {
	test("an unscouted user sees exactly what the market sees", () => {
		for (const years of [0, 2, 6]) {
			for (const pid of sample(UNSCOUTED_CHECKS, (i) => i)) {
				const p = makeCase(base, {
					pid,
					yearsInLeague: years,
					age: 22 + years,
				});
				assert.deepEqual(
					estimateFor(p, USER_TID).ratings,
					estimateFor(p, PUBLIC_TID).ratings,
				);
			}
		}
	});

	test("what a report tells the user fades with every season since it arrived", () => {
		const sds = YEARS_STALE.map((ago) => sdOf(veteran(1, [SEASON - ago])));
		const market = estimateFor(veteran(1, []), PUBLIC_TID).sds[RATING]!;
		for (let i = 1; i < sds.length; i++) {
			assert.isAbove(sds[i]!, sds[i - 1]!);
		}
		for (const sd of sds) {
			assert.isAtMost(sd, market + 1e-9);
		}
	});

	test("two reports are worth more than one, and a stale pair is worth less than a fresh one", () => {
		const fresh = sdOf(veteran(1, [SEASON], 2));
		const single = sdOf(veteran(1, [SEASON], 1));
		const stale = sdOf(veteran(1, [SEASON - 3], 2));
		assert.isBelow(fresh, single);
		assert.isAbove(stale, fresh);
	});

	test("an injury announced last season makes the reading less certain, a minor one does not", () => {
		const plain = (extra: { season: number; games: number }[]) =>
			makeCase(base, {
				pid: 1,
				yearsInLeague: 9,
				age: 30,
				reportSeasons: [SEASON - 1],
				injurySeasons: extra,
			});
		const severe = estimateFor(
			plain([{ season: SEASON, games: 15 }]),
			USER_TID,
		);
		const none = estimateFor(plain([]), USER_TID);
		const minor = estimateFor(plain([{ season: SEASON, games: 1 }]), USER_TID);
		assert.isAbove(severe.sds.spd!, none.sds.spd!);
		assert.strictEqual(minor.sds.spd, none.sds.spd);
		assert.strictEqual(severe.sds.tha, none.sds.tha);
	});

	test("how uncertain an estimate is never depends on what the rating really did", () => {
		const widths = new Set<number>();
		for (const shift of sample(30, (i) => ((i * 37) % 41) - 20)) {
			const p = veteran(1, [SEASON - 2]);
			const row = rowOf(p) as unknown as Record<string, number>;
			row[RATING] = 50 + shift;
			widths.add(estimateFor(p, USER_TID).sds[RATING]!);
		}
		assert.strictEqual(widths.size, 1);
	});

	test("a prospect's report ages from the season it arrived, though he has not played yet", () => {
		const prospect = (reportSeasons: number[]) =>
			makeCase(base, {
				pid: 1,
				tid: PLAYER.UNDRAFTED,
				yearsInLeague: 0,
				age: 21,
				reportSeasons,
			});
		const fresh = sdOf(prospect([SEASON]));
		const old = sdOf(prospect([SEASON - 2]));
		const none = sdOf(prospect([]));
		assert.isAbove(old, fresh);
		assert.isAtMost(old, none);
	});

	test("every rating sd an estimate shows is the same for players whose ratings are not", () => {
		const alike = (shift: number) => {
			const p = veteran(1, [SEASON - 2]);
			const row = rowOf(p) as unknown as Record<string, number>;
			for (const key of RATINGS) {
				if (typeof row[key] === "number" && key !== "hgt") {
					row[key] = row[key]! + shift;
				}
			}
			return p;
		};
		for (const tid of [USER_TID, PUBLIC_TID, OTHER_TID]) {
			const low = estimateFor(alike(-20), tid, { full: true });
			const high = estimateFor(alike(20), tid, { full: true });
			assert.deepEqual(low.sds, high.sds, `tid ${tid}`);
		}
	});

	test("what an injury took from a player's ratings changes nothing a team sees, only that it happened", () => {
		const hurt = (ovrDrop: number, potDrop: number) => {
			const p = veteran(1, [SEASON - 1]);
			return {
				...p,
				injuries: [
					{
						season: SEASON,
						games: HURT_GAMES,
						type: "Test injury",
						ovrDrop,
						potDrop,
					},
				],
			};
		};
		for (const tid of [USER_TID, PUBLIC_TID]) {
			assert.deepEqual(
				estimateFor(hurt(0, 0), tid, { full: true }),
				estimateFor(hurt(LARGE_DROP, LARGE_DROP), tid, { full: true }),
				`tid ${tid}`,
			);
		}
	});

	test("a stale report minus a fresh one says nothing about how much the rating changed", () => {
		const changes: number[] = [];
		const gaps: number[] = [];
		for (const pid of sample(NUM_PLAYERS, (i) => i)) {
			const change = ((pid * 7919) % 1000) / 1000;
			const shift = Math.round((change - 0.5) * 2 * CHANGE_SD);
			const stale = veteran(pid, [SEASON - 2]);
			const fresh = veteran(pid, [SEASON]);
			for (const p of [stale, fresh]) {
				(rowOf(p) as unknown as Record<string, number>)[RATING] = 50 + shift;
			}
			changes.push(shift);
			gaps.push(
				estimateFor(stale, USER_TID).ratings[RATING]! -
					estimateFor(fresh, USER_TID).ratings[RATING]!,
			);
		}
		assert.isBelow(Math.abs(correlation(changes, gaps)), NEAR_ZERO);
	});

	test("the user's error is nested in the market's whatever the age of the reports", () => {
		for (const reportSeasons of [[], [SEASON], [SEASON - 3]]) {
			const players = sample(NUM_PLAYERS, (pid) => veteran(pid, reportSeasons));
			const user = players.map((p) => errorOf(p, USER_TID));
			const market = players.map((p) => marketErrorOf(p));
			const ratio = covariance(user, market) / variance(user);
			assert.closeTo(ratio, 1, NESTING_TOLERANCE, `reports ${reportSeasons}`);
		}
	});

	test("two reports in one season cannot be extrapolated to the truth", () => {
		const players = sample(NUM_PLAYERS, (pid) => ({
			one: veteran(pid, [SEASON], 1),
			two: veteran(pid, [SEASON], 2),
		}));
		const errorTwo = players.map(({ two }) => errorOf(two, USER_TID));
		const gap = players.map(
			({ one, two }) =>
				estimateFor(two, USER_TID).ratings[RATING]! -
				estimateFor(one, USER_TID).ratings[RATING]!,
		);
		assert.isBelow(Math.abs(correlation(errorTwo, gap)), NEAR_ZERO);
	});

	test("the interval of a report two seasons old covers the truth about 90% of the time", () => {
		const players = sample(NUM_PLAYERS, (pid) => veteran(pid, [SEASON - 2]));
		const result = coverage(players, USER_TID);
		assert.isAbove(result, COVERAGE_LOW);
		assert.isBelow(result, COVERAGE_HIGH);
	});

	test("an outside veteran's interval covers about 90%", () => {
		const players = sample(NUM_PLAYERS, (pid) =>
			makeCase(base, { pid, tid: OTHER_TID, yearsInLeague: 6, age: 29 }),
		);
		const result = coverage(players, USER_TID);
		assert.isAbove(result, COVERAGE_LOW);
		assert.isBelow(result, COVERAGE_HIGH);
	});
});
