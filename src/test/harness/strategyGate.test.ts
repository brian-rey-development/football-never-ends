import { assert, describe, test } from "vitest";
import { formatRows, gateFailures } from "./effectGate.ts";
import type { BalanceRun, TeamSeasonRow } from "./runResult.ts";
import { bonferroniZ, normalQuantile } from "./stats.ts";
import {
	ageGapSamples,
	contendingShareBySeason,
	contendingShareSamples,
	evaluateStrategy,
	marketPayrollSamples,
	overCapSamples,
	rebuildAgeChangeSamples,
	spellLengthSamples,
	switchRateSamples,
	winShareGapSamples,
} from "./strategyGate.ts";

type Strategy = "contending" | "rebuilding";

const NUM_TEAMS = 32;
const NUM_GAMES = 17;
const FIRST_SEASON = 2016;
const PAYROLL = 190000;
const EPS = 1e-9;

type Spec = Partial<TeamSeasonRow> & { strategy: Strategy };

const row = (season: number, tid: number, spec: Spec): TeamSeasonRow => ({
	season,
	tid,
	won: 8,
	lost: 9,
	tied: 0,
	payroll: PAYROLL,
	capRoom: 10000,
	rookiePayroll: 0,
	rosterSize: 53,
	madePlayoffs: false,
	wonTitle: false,
	rosterAge: 26.5,
	popRank: tid + 1,
	deadMoney: 0,
	emptyKeyPositions: 0,
	...spec,
});

const runOf = (
	seasons: number,
	specOf: (tid: number, k: number) => Spec,
): BalanceRun => ({
	seed: 1,
	gms: [],
	trades: [],
	decisions: { drafts: [], signings: [], reSigns: [] },
	teamSeasons: Array.from({ length: seasons }, (_, k) =>
		Array.from({ length: NUM_TEAMS }, (_, tid) =>
			row(FIRST_SEASON + k, tid, specOf(tid, k)),
		),
	).flat(),
});

// A league that meets every target: teams hold a direction for five seasons, contenders win more, are older and big markets pay a little more
const SPELL = 5;
const SWITCH_TOLERANCE = 0.02;
const healthySpec = (tid: number, k: number): Spec => {
	const contending = Math.floor((k + tid) / SPELL) % 2 === 0;
	return {
		strategy: contending ? "contending" : "rebuilding",
		won: contending ? 10 : 7.5,
		lost: contending ? 7 : 9.5,
		rosterAge: contending ? 27 : 26.1,
		payroll: tid < 8 ? PAYROLL * 1.02 : PAYROLL,
	};
};

const healthy = (leagues = 6, seasons = 12) =>
	Array.from({ length: leagues }, () => runOf(seasons, healthySpec));

const failed = (runs: BalanceRun[]) =>
	gateFailures(evaluateStrategy(runs)).map((r) => r.id);

describe("normal quantile", () => {
	test("matches the known points of the normal distribution", () => {
		assert.closeTo(normalQuantile(0.975), 1.959964, 1e-5);
		assert.closeTo(normalQuantile(0.5), 0, EPS);
		assert.closeTo(normalQuantile(0.001), -3.090232, 1e-5);
		assert.isNaN(normalQuantile(0));
	});

	test("a family of rows widens the interval", () => {
		assert.closeTo(bonferroniZ(1), 1.959964, 1e-5);
		assert.closeTo(bonferroniZ(8), normalQuantile(1 - 0.05 / 16), EPS);
		assert.isAbove(bonferroniZ(7), bonferroniZ(1));
	});
});

describe("strategy samples", () => {
	test("the switch rate is the share of teams that changed direction", () => {
		const runs = healthy(1);
		const samples = switchRateSamples(runs);
		assert.lengthOf(samples, 11);
		samples.forEach((x) => assert.closeTo(x, 1 / SPELL, SWITCH_TOLERANCE));
	});

	test("a league where nobody changes has a switch rate of zero and no spell", () => {
		const still = [runOf(6, () => ({ strategy: "rebuilding" }))];
		assert.deepStrictEqual(switchRateSamples(still), [0, 0, 0, 0, 0]);
		assert.deepStrictEqual(spellLengthSamples(still), []);
	});

	test("the spell length is the seasons a direction lasts", () => {
		const [spell] = spellLengthSamples(healthy(1));
		assert.closeTo(spell!, SPELL, 0.2);
	});

	test("the win share gap is contenders minus rebuilders", () => {
		winShareGapSamples(healthy(1)).forEach((gap) =>
			assert.closeTo(gap, 2.5 / NUM_GAMES, EPS),
		);
	});

	test("the age gap skips the first seasons", () => {
		const samples = ageGapSamples(healthy(1));
		assert.lengthOf(samples, 9);
		samples.forEach((gap) => assert.closeTo(gap, 0.9, EPS));
	});

	test("a rebuild is read against the league, three offseasons on", () => {
		const samples = rebuildAgeChangeSamples(healthy(1));
		assert.isAbove(samples.length, 0);
		samples.forEach((change) => assert.closeTo(change, -0.9, 0.5));
	});

	test("the market payroll gap is the top 8 over the bottom 8", () => {
		marketPayrollSamples(healthy(1)).forEach((gap) =>
			assert.closeTo(gap, 0.02, EPS),
		);
	});

	test("the contending share is read by season, and after the first seasons for the row", () => {
		const ratchet = [
			runOf(6, (tid, k) => ({
				strategy: tid < 8 * (k + 1) ? "contending" : "rebuilding",
			})),
		];
		assert.deepStrictEqual(
			contendingShareBySeason(ratchet),
			[0.25, 0.5, 0.75, 1, 1, 1],
		);
		assert.deepStrictEqual(contendingShareSamples(ratchet), [1, 1, 1]);
	});

	test("over the cap counts teams with negative room", () => {
		const runs = [
			runOf(2, (tid) => ({
				strategy: "contending",
				capRoom: tid < 4 ? -100 : 100,
			})),
		];
		assert.deepStrictEqual(overCapSamples(runs), [
			4 / NUM_TEAMS,
			4 / NUM_TEAMS,
		]);
	});
});

describe("strategy gate", () => {
	test("passes a league that meets every target", () => {
		const rows = evaluateStrategy(healthy());
		assert.deepStrictEqual(gateFailures(rows), [], formatRows(rows));
	});

	test("fails the switch rate when no team ever changes direction", () => {
		const frozen = Array.from({ length: 6 }, () =>
			runOf(8, (tid) => ({
				...healthySpec(tid, 0),
				strategy: tid % 2 === 0 ? "contending" : "rebuilding",
			})),
		);
		assert.include(failed(frozen), "S:switchRate");
	});

	test("fails the contending share when the league ratchets to contending", () => {
		const ratchet = Array.from({ length: 6 }, () =>
			runOf(10, (tid, k) => ({
				...healthySpec(tid, k),
				strategy: tid < 4 * (k + 1) ? "contending" : "rebuilding",
			})),
		);
		assert.include(failed(ratchet), "S:contendingShare");
	});

	test("fails the age gap when both directions are the same age", () => {
		const flat = Array.from({ length: 6 }, () =>
			runOf(12, (tid, k) => ({ ...healthySpec(tid, k), rosterAge: 26.5 })),
		);
		assert.include(failed(flat), "S:ageGap");
	});

	test("fails the cap row when a tenth of the teams end above the cap", () => {
		const over = Array.from({ length: 6 }, (_, i) =>
			runOf(12, (tid, k) => ({
				...healthySpec(tid, k),
				capRoom: (tid + k + i) % 10 === 0 ? -500 : 500,
			})),
		);
		assert.include(failed(over), "S:overCap");
	});

	test("allows the one empty key position the old rate explains, and fails on a run of them", () => {
		const runs = healthy();
		runs[0]!.teamSeasons[5]!.emptyKeyPositions = 1;
		assert.notInclude(failed(runs), "S:emptyKey");
		runs[1]!.teamSeasons.slice(0, 12).forEach((row) => {
			row.emptyKeyPositions = 1;
		});
		assert.include(failed(runs), "S:emptyKey");
	});

	test("rows of result files without the strategy fields are left out", () => {
		const old = [
			runOf(4, () => ({ strategy: undefined as unknown as Strategy })),
		];
		const rows = evaluateStrategy(old);
		assert.deepStrictEqual(gateFailures(rows), [], formatRows(rows));
	});
});
