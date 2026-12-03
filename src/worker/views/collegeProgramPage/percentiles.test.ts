import { assert, describe, test } from "vitest";
import type { CollegeTeam } from "@fne/college";
import { shapePercentiles } from "./percentiles.ts";
import {
	standingOf,
	seasonDocOf,
	gameOf,
	factsOf,
} from "../../../test/fixtures/college.ts";
import { AAA, BBB, DDD, EEE, TEAMS } from "./fixtures.ts";

describe("percentiles", () => {
	const teams = TEAMS;
	const season = seasonDocOf({
		standings: [
			standingOf(0, 6, 4, 0, 0, 300, 150),
			standingOf(1, 6, 4, 0, 0, 400, 100),
			standingOf(2, 6, 4, 0, 0, 200, 200),
			standingOf(3, 6, 4, 0, 0, 100, 300),
			standingOf(4, 6, 4, 0, 0, 0, 250),
		],
	});
	const yards = (ctid: number, total: number) =>
		[ctid, { pssYds: total / 2, rusYds: total / 2 }] as const;
	const facts = factsOf([gameOf(1, 0, 1, 1, 1)], {
		teams: new Map([
			yards(0, 4000),
			yards(1, 6000),
			yards(2, 5000),
			yards(3, 2000),
			yards(4, 1000),
		]),
	});

	test("each row ranks the program among all the programs that played", () => {
		const rows = shapePercentiles(AAA, teams, season, facts);
		const byKey = Object.fromEntries(rows.map((row) => [row.key, row]));
		assert.strictEqual(byKey.pointsFor!.percentile, 75);
		assert.strictEqual(byKey.pointsFor!.value, 30);
		assert.strictEqual(byKey.pointsAgainst!.percentile, 75);
		assert.strictEqual(byKey.pointsAgainst!.value, 15);
		assert.strictEqual(byKey.yardsFor!.percentile, 50);
		assert.strictEqual(byKey.yardsFor!.value, 400);
	});

	test("a program that leads the nation is held at 99 and the last one at 1", () => {
		const first = shapePercentiles(BBB, teams, season, facts);
		assert.strictEqual(
			first.find((r) => r.key === "pointsFor")!.percentile,
			99,
		);
		const last = shapePercentiles(EEE, teams, season, facts);
		assert.strictEqual(last.find((r) => r.key === "pointsFor")!.percentile, 1);
	});

	test("without season facts the yards rows are left out", () => {
		const rows = shapePercentiles(AAA, teams, season, undefined);
		assert.deepStrictEqual(
			rows.map((row) => row.key),
			["pointsFor", "pointsAgainst"],
		);
	});

	test("with no game played there is no percentile", () => {
		assert.deepStrictEqual(
			shapePercentiles(AAA, teams, seasonDocOf({}), undefined),
			[],
		);
	});
});

describe("advanced percentiles", () => {
	const tracked = (
		ctid: number,
		drb: number,
		rusPly: number,
		epa: number,
		succ: number,
	): [number, Record<string, number>] => [
		ctid,
		{ drb, rusPly, drbEpa: epa, drbSucc: succ },
	];
	const season = seasonDocOf({
		standings: [0, 1, 2, 3, 4].map((ctid) => standingOf(ctid, 6, 4, 0, 0)),
	});
	const facts = factsOf([gameOf(1, 0, 1, 1, 1)], {
		teams: new Map([
			tracked(0, 60, 40, 10, 46),
			tracked(1, 30, 70, 30, 60),
			tracked(2, 50, 50, 20, 50),
			tracked(3, 70, 30, 0, 40),
			tracked(4, 80, 20, -10, 30),
		]),
	});
	const rowsOf = (subject: CollegeTeam, among = facts) =>
		Object.fromEntries(
			shapePercentiles(subject, TEAMS, season, among).map((row) => [
				row.key,
				row,
			]),
		);

	test("EPA per play and success rate rank the offense among every program", () => {
		const rows = rowsOf(AAA);
		assert.closeTo(rows.epaPlay!.value, 0.1, 1e-9);
		assert.strictEqual(rows.epaPlay!.percentile, 50);
		assert.strictEqual(rows.epaPlay!.digits, 2);
		assert.closeTo(rows.success!.value, 46, 1e-9);
		assert.strictEqual(rows.success!.percentile, 50);
		assert.strictEqual(rows.success!.unit, "%");
	});

	test("pass rate is a neutral fact that still carries its percentile", () => {
		const row = rowsOf(DDD).passRate!;
		assert.closeTo(row.value, 70, 1e-9);
		assert.strictEqual(row.percentile, 75);
		assert.isTrue(row.neutral);
		assert.isUndefined(rowsOf(DDD).epaPlay!.neutral);
	});

	test("every advanced row explains itself", () => {
		const rows = rowsOf(AAA);
		for (const key of ["epaPlay", "success", "passRate"]) {
			assert.isString(rows[key]!.tip);
		}
	});

	test("totals that were kept without tracked plays leave the advanced rows out", () => {
		const boxOnly = factsOf([gameOf(1, 0, 1, 1, 1)], {
			teams: new Map([0, 1, 2, 3, 4].map((id) => [id, { pssYds: 100 }])),
		});
		assert.deepStrictEqual(Object.keys(rowsOf(AAA, boxOnly)).sort(), [
			"pointsAgainst",
			"pointsFor",
			"yardsFor",
		]);
	});

	test("a program with no tracked plays is not ranked against the others", () => {
		const partial = factsOf([gameOf(1, 0, 1, 1, 1)], {
			teams: new Map([tracked(0, 60, 40, 10, 46), [1, { pssYds: 100 }]]),
		});
		assert.isUndefined(rowsOf(BBB, partial).epaPlay);
	});
});
