import { assert, describe, test } from "vitest";
import {
	BALANCE_MARGINS,
	evaluateBalance,
	evaluateStress,
} from "./balanceGate.ts";
import { formatRows, gateFailures } from "./effectGate.ts";
import { syntheticBalance, syntheticStress } from "./fixtures/synthetic.ts";
import type { BalanceRun, SigningRow } from "./runResult.ts";

const LEAGUES = 6;
const NFL = { winSpread: 3.15, winPersistence: 0.33 };
// What Lane D measured for the mean shift in re-sign contract years, against a margin of 0.15
const LANE_D_RESIGN_SHIFT = -0.12;
const FAR_OUTSIDE_RESIGN_SHIFT = -0.3;

const failed = (rows: Parameters<typeof gateFailures>[0]) =>
	gateFailures(rows).map((row) => row.id);

const balance = (options: Parameters<typeof syntheticBalance>[0]) => {
	const { on, off, limits } = syntheticBalance(options);
	return evaluateBalance(on, off, NFL, limits);
};

describe("balance gate", () => {
	test("passes when on equals off plus noise", () => {
		const rows = balance({ leagues: LEAGUES });
		assert.deepStrictEqual(failed(rows), [], formatRows(rows));
	});

	test("lists a row for each new decision and each hard check", () => {
		const ids = balance({ leagues: 2 }).map((row) => row.id);
		assert.includeMembers(ids, [
			"draftAge",
			"signingAge",
			"contractYears",
			"reSignYears",
			"overCap",
			"shortRoster",
		]);
	});

	test("fails dominance when one archetype wins two more games a season", () => {
		const rows = balance({
			leagues: LEAGUES,
			boostedArchetype: "gambler",
			boost: 2,
		});
		assert.include(failed(rows), "gambler:wins");
	});

	test("fails draft age when the drawn league drafts half a year older", () => {
		const rows = balance({
			leagues: LEAGUES,
			decisionShift: { draftAge: 0.5 },
		});
		assert.deepStrictEqual(failed(rows), ["draftAge"], formatRows(rows));
	});

	test("fails the age of signings and the contract years of signings", () => {
		const rows = balance({
			leagues: LEAGUES,
			decisionShift: { signingAge: 0.8, contractYears: 0.4 },
		});
		assert.deepStrictEqual(
			failed(rows),
			["signingAge", "contractYears"],
			formatRows(rows),
		);
	});

	test("keeps the re-sign contract years row inside its margin at the shift Lane D measured", () => {
		const rows = balance({
			leagues: LEAGUES,
			decisionShift: { reSignYears: LANE_D_RESIGN_SHIFT },
		});
		assert.deepStrictEqual(failed(rows), [], formatRows(rows));
		assert.isBelow(
			Math.abs(LANE_D_RESIGN_SHIFT),
			BALANCE_MARGINS.reSignYears.absolute,
		);
	});

	test("fails the re-sign contract years row when the shift is twice that", () => {
		const rows = balance({
			leagues: LEAGUES,
			decisionShift: { reSignYears: FAR_OUTSIDE_RESIGN_SHIFT },
		});
		assert.deepStrictEqual(failed(rows), ["reSignYears"], formatRows(rows));
	});

	test("lets rookie contracts through a hard cap and counts everything else", () => {
		const { on, off, limits } = syntheticBalance({
			leagues: 2,
			overCapTeams: 1,
		});
		const rookies = on.map((run) => ({
			...run,
			teamSeasons: run.teamSeasons.map((row) => ({
				...row,
				rookiePayroll: row.capRoom < 0 ? -row.capRoom : 0,
			})),
		}));
		const rows = evaluateBalance(rookies, off, NFL, limits);
		assert.notInclude(failed(rows), "overCap");
		assert.match(rows.find((row) => row.id === "overCap")!.detail, /rookie/);
	});

	test("fails the hard checks on one team over the cap or one short roster", () => {
		assert.deepStrictEqual(
			failed(balance({ leagues: LEAGUES, overCapTeams: 1 })),
			["overCap"],
		);
		assert.deepStrictEqual(
			failed(balance({ leagues: LEAGUES, shortRosterTeams: 1 })),
			["shortRoster"],
		);
	});
});

type Limits = Parameters<typeof evaluateBalance>[3];

const SHORT_YEARS = 1.6;
const LONG_YEARS = 2.4;
const FLAT_YEARS = 2;
const SHORT_GM_EVENTS = 9;
const LONG_GM_EVENTS = 1;
const FLAT_EVENTS = 5;

const resignRow = (tid: number, years: number): SigningRow => ({
	season: 1,
	tid,
	age: 27,
	pos: "QB",
	amount: 2000,
	years,
});

const withReSigns = (
	runs: readonly BalanceRun[],
	events: (tid: number, index: number) => SigningRow[],
): BalanceRun[] =>
	runs.map((run) => ({
		...run,
		decisions: {
			...run.decisions,
			reSigns: run.gms.flatMap((gm, index) => events(gm.tid, index)),
		},
	}));

const repeated = (tid: number, years: number, count: number) =>
	Array.from({ length: count }, () => resignRow(tid, years));

describe("re-sign years row", () => {
	const reSignRow = (on: BalanceRun[], off: BalanceRun[], limits: Limits) =>
		evaluateBalance(on, off, NFL, limits).find(
			(row) => row.id === "reSignYears",
		)!;

	test("is the mean of each GM's own mean, so GMs who re-sign more do not weigh more", () => {
		const { on, off, limits } = syntheticBalance({ leagues: LEAGUES });
		const skewed = withReSigns(on, (tid, index) =>
			index % 2 === 0
				? repeated(tid, SHORT_YEARS, SHORT_GM_EVENTS)
				: repeated(tid, LONG_YEARS, LONG_GM_EVENTS),
		);
		const flat = withReSigns(off, (tid) =>
			repeated(tid, FLAT_YEARS, FLAT_EVENTS),
		);
		const row = reSignRow(skewed, flat, limits);
		assert.isTrue(row.pass, row.detail);
		assert.isBelow(
			Math.abs(Number(/diff (-?[\d.]+)/.exec(row.detail)![1])),
			0.05,
		);
	});

	test("still fails when the GMs themselves sign shorter deals", () => {
		const { on, off, limits } = syntheticBalance({ leagues: LEAGUES });
		const shorter = withReSigns(on, (tid) =>
			repeated(tid, SHORT_YEARS, FLAT_EVENTS),
		);
		const flat = withReSigns(off, (tid) =>
			repeated(tid, FLAT_YEARS, FLAT_EVENTS),
		);
		assert.isFalse(reSignRow(shorter, flat, limits).pass);
	});
});

describe("stress gate", () => {
	const stress = (options: Parameters<typeof syntheticStress>[0]) => {
		const { extreme, off, limits } = syntheticStress(options);
		return evaluateStress(extreme, off, limits);
	};

	test("passes when the extremes stay under the cap, above the minimum roster and close to the control", () => {
		const rows = stress({ leagues: 3 });
		assert.deepStrictEqual(failed(rows), [], formatRows(rows));
		assert.deepStrictEqual(
			rows.map((row) => row.id),
			[
				"stress:overCap",
				"stress:shortRoster",
				"stress:wins:high",
				"stress:wins:low",
			],
		);
	});

	test("fails on a team over the cap or on a short roster", () => {
		assert.deepStrictEqual(failed(stress({ leagues: 3, overCapTeams: 1 })), [
			"stress:overCap",
		]);
		assert.deepStrictEqual(
			failed(stress({ leagues: 3, shortRosterTeams: 1 })),
			["stress:shortRoster"],
		);
	});

	test("fails the side that wins or loses more than two games a season", () => {
		assert.deepStrictEqual(failed(stress({ leagues: 3, highBoost: 3 })), [
			"stress:wins:high",
			"stress:wins:low",
		]);
		assert.deepStrictEqual(failed(stress({ leagues: 3, highBoost: 1 })), []);
	});

	test("reports instead of passing when there is no control league", () => {
		const { extreme, limits } = syntheticStress({ leagues: 3 });
		const rows = evaluateStress(extreme, [], limits);
		assert.include(failed(rows), "stress:wins:high");
	});
});
