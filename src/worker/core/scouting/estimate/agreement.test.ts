import { afterAll, assert, beforeAll, describe, test } from "vitest";
import { SAMPLING_TIMEOUT_MS } from "../../../../test/timeouts.ts";
import { correlation, mean, variance } from "../../../../test/harness/stats.ts";
import { RATINGS } from "@fne/football";
import {
	SCOUTING_CONSTANTS,
	PUBLIC_TID,
	getAgreement,
	getAgreementThresholds,
	getReportQuality,
	getSpread,
	asRecord,
} from "@fne/football/scouting";
import { saveWorkerState } from "../../../../test/helpers.ts";
import {
	estimateFor,
	makeBase,
	makeCase,
	OTHER_TID,
	RATING,
	rowOf,
	sample,
	SEASON,
	SEED,
	setSeed,
	setUpLeague,
	USER_TID,
	AI_TID,
	type TestPlayer,
} from "../../../../test/scouting/testKit.ts";
// The slowest check here takes about 2 seconds, and a loaded machine has taken several times that, so the default of 5 seconds is too close
const NUM_SAMPLES = 40000;
const { CONSISTENT_SHARE, MIXED_SHARE } = SCOUTING_CONSTANTS;
const SHARES_BY_LABEL = [
	["Consistent", CONSISTENT_SHARE],
	["Mixed", MIXED_SHARE - CONSISTENT_SHARE],
	["Split", 1 - MIXED_SHARE],
] as const;
const NUM_LEAGUES = 12;
const NUM_PLAYERS = 4000;

// Three standard errors, so a check that holds for the model fails by chance about once in 370 runs
const SIGMAS = 3;

// The mean of the correlations of NUM_LEAGUES leagues of NUM_PLAYERS players, each of which has a standard error of 1 / sqrt(n) around zero
const NEAR_ZERO = SIGMAS / Math.sqrt(NUM_PLAYERS) / Math.sqrt(NUM_LEAGUES);

const shareTolerance = (share: number) =>
	SIGMAS * Math.sqrt((share * (1 - share)) / NUM_SAMPLES);

const QUALITY_INTEGRAL_STEPS = 600_000;
const QUALITY_INTEGRAL_RANGE = 60;
const HIGH_SPREAD = 4;
const LOW_SPREAD = 0.05;
const TRUTH_RANGE = 40;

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

const spreadOf = (pid: number, key = RATING, ordinal = 0) =>
	getSpread(SEED, pid, USER_TID, ordinal, key);

const scouted = (pid: number, seasons: number[], truth?: number) => {
	const p = makeCase(base, {
		pid,
		tid: OTHER_TID,
		yearsInLeague: 5,
		age: 27,
		reportSeasons: seasons,
	});
	if (truth !== undefined) {
		asRecord(rowOf(p))[RATING] = truth;
	}
	return p;
};

describe("scout agreement", () => {
	test("the spread of a report is the sample variance of its scouts' readings", () => {
		const spreads = sample(NUM_SAMPLES, (pid) => spreadOf(pid));
		assert.closeTo(mean(spreads), 1, SIGMAS / Math.sqrt(NUM_SAMPLES));
		assert.isAbove(Math.min(...spreads), 0);
	});

	test("a report's spread is always the same and different for each rating, report and player", () => {
		assert.strictEqual(spreadOf(7), spreadOf(7));
		assert.notStrictEqual(spreadOf(7), spreadOf(8));
		assert.notStrictEqual(spreadOf(7), spreadOf(7, "thv"));
		assert.notStrictEqual(spreadOf(7), spreadOf(7, RATING, 1));
	});

	test("a split report adds less precision than a consistent one, and the same on average as before", () => {
		assert.isAbove(getReportQuality(LOW_SPREAD), getReportQuality(HIGH_SPREAD));
		const qualities = sample(NUM_SAMPLES, (pid) =>
			getReportQuality(spreadOf(pid)),
		);
		assert.closeTo(
			mean(qualities),
			1,
			SIGMAS * Math.sqrt(variance(qualities) / NUM_SAMPLES),
		);
	});

	test("the scale of a report's precision is what makes its mean 1 over exponential spreads, to a millionth", () => {
		const { AGREEMENT_FLOOR, REPORT_QUALITY_SCALE } = SCOUTING_CONSTANTS;
		const step = QUALITY_INTEGRAL_RANGE / QUALITY_INTEGRAL_STEPS;
		let total = 0;
		for (let i = 0; i <= QUALITY_INTEGRAL_STEPS; i++) {
			const x = i * step;
			const weight =
				i === 0 || i === QUALITY_INTEGRAL_STEPS ? 1 : i % 2 === 0 ? 2 : 4;
			total += (weight * Math.exp(-x)) / (x + AGREEMENT_FLOOR);
		}
		const meanInverse = (total * step) / 3;
		assert.closeTo(REPORT_QUALITY_SCALE * meanInverse, 1, 1e-6);
	});

	test("spreads are labelled Consistent, Mixed and Split in the shares the constants give, however many reports there are", () => {
		for (const reports of [1, 2, 3]) {
			const labels = sample(NUM_SAMPLES, (pid) =>
				getAgreement(
					mean(
						Array.from({ length: reports }, (_, i) => spreadOf(pid, RATING, i)),
					),
					reports,
				),
			);
			const share = (label: string) =>
				labels.filter((l) => l === label).length / labels.length;
			for (const [label, expected] of SHARES_BY_LABEL) {
				assert.closeTo(
					share(label),
					expected,
					shareTolerance(expected),
					`${reports} ${label}`,
				);
			}
		}
		const [consistent, mixed] = getAgreementThresholds(1);
		assert.closeTo(consistent, -Math.log(1 - CONSISTENT_SHARE), 1e-6);
		assert.closeTo(mixed, -Math.log(1 - MIXED_SHARE), 1e-6);
	});

	test(
		"how much the scouts agreed says nothing about the sign or size of the error, or about the truth",
		{ timeout: SAMPLING_TIMEOUT_MS },
		() => {
			const sums = { error: 0, size: 0, truth: 0 };
			for (let seed = 1; seed <= NUM_LEAGUES; seed++) {
				setSeed(seed);
				const players = sample(NUM_PLAYERS, (pid) =>
					scouted(
						pid,
						[SEASON],
						50 + ((pid * 7919) % (2 * TRUTH_RANGE + 1)) - TRUTH_RANGE,
					),
				);
				const spreads = players.map((p) =>
					getSpread(seed, p.pid, USER_TID, 0, RATING),
				);
				const estimates = players.map((p) => estimateFor(p, USER_TID));
				const truths = players.map((p) => asRecord(rowOf(p))[RATING]!);
				const errors = estimates.map(
					(est, i) => est.ratings[RATING]! - truths[i]!,
				);
				const sizes = estimates.map(
					(est, i) => Math.abs(errors[i]!) / est.sds[RATING]!,
				);
				sums.error += correlation(spreads, errors) / NUM_LEAGUES;
				sums.size += correlation(spreads, sizes) / NUM_LEAGUES;
				sums.truth += correlation(spreads, truths) / NUM_LEAGUES;
			}
			setSeed(SEED);
			assert.isBelow(Math.abs(sums.error), NEAR_ZERO);
			assert.isBelow(Math.abs(sums.size), NEAR_ZERO);
			assert.isBelow(Math.abs(sums.truth), NEAR_ZERO);
		},
	);

	test(
		"a split report really is read less accurately, which the interval it shows says",
		{ timeout: SAMPLING_TIMEOUT_MS },
		() => {
			const split: number[] = [];
			const consistent: number[] = [];
			for (const pid of sample(NUM_PLAYERS, (i) => i)) {
				const p = scouted(pid, [SEASON]);
				const est = estimateFor(p, USER_TID);
				const error = est.ratings[RATING]! - asRecord(rowOf(p))[RATING]!;
				const label = getAgreement(spreadOf(pid), 1);
				if (label === "Split") {
					split.push(error);
				} else if (label === "Consistent") {
					consistent.push(error);
				}
			}
			assert.isAbove(variance(split), variance(consistent));
		},
	);
});

describe("what the user is shown about agreement", () => {
	test("nothing until the user has a report on the player", () => {
		for (const tid of [USER_TID, PUBLIC_TID, AI_TID]) {
			const est = estimateFor(scouted(1, []), tid);
			assert.isUndefined(est.agreement);
			assert.isUndefined(est.lastScoutedSeason);
		}
	});

	test("a label for every rating he is judged on and the season of the latest report", () => {
		const est = estimateFor(scouted(1, [SEASON - 3, SEASON - 1]), USER_TID);
		const keys = Object.keys(est.agreement!);
		assert.notInclude(keys, "hgt");
		for (const key of RATINGS.filter((k) => k !== "hgt")) {
			assert.include(
				["Consistent", "Mixed", "Split"],
				est.agreement![key],
				key,
			);
		}
		assert.strictEqual(est.lastScoutedSeason, SEASON - 1);
	});

	test("another league's seed gives the same report another spread, and the first seed gets it back", () => {
		const p = scouted(1, [SEASON]);
		const first = estimateFor(p, USER_TID).sds[RATING];
		setSeed(SEED + 1);
		const second = estimateFor(p, USER_TID).sds[RATING];
		setSeed(SEED);
		assert.notStrictEqual(first, second);
		assert.strictEqual(estimateFor(p, USER_TID).sds[RATING], first);
	});

	test("an AI team's reports on a player are never shown", () => {
		const p = scouted(1, []);
		const withAiReport = {
			...p,
			scoutingReports: [
				{ ...scouted(1, [SEASON]).scoutingReports![0]!, tid: AI_TID },
			],
		};
		assert.isUndefined(estimateFor(withAiReport, USER_TID).agreement);
		assert.isUndefined(estimateFor(withAiReport, AI_TID).agreement);
	});

	test("the labels are for the reports there were by the season of the row", () => {
		const p = scouted(1, [SEASON - 1, SEASON]);
		const past = { ...rowOf(p), season: SEASON - 1 };
		const est = estimateFor(
			{ ...p, ratings: [past] as TestPlayer["ratings"] },
			USER_TID,
		);
		assert.strictEqual(est.lastScoutedSeason, SEASON - 1);
	});
});
