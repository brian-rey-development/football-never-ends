import { meanOr } from "@fne/kernel";
import { assert, describe, test } from "vitest";
import { fourthDownProbabilities } from "./fourthDownChoice.ts";
import { TENDENCY_SD, teamGoTendency } from "./fourthDownTendency.ts";
import {
	TEAM_GO_TENDENCY_PERSISTENCE,
	TEAM_GO_TENDENCY_SD,
} from "../generated/fourthDownRates.ts";
import { PHASE_EARLY } from "./situation.ts";

const mean = (xs: readonly number[]) => meanOr(xs, Number.NaN);

const TEAMS = 3000;
const SEASON = 2030;
const MAX_CROSS_CORRELATION = 0.07;

const sample = (season: number) =>
	Array.from({ length: TEAMS }, (_, tid) =>
		teamGoTendency({ lid: 7, tid, season }),
	);

const sd = (xs: number[]) => {
	const m = mean(xs);
	return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / xs.length);
};
const correlation = (xs: number[], ys: number[]) => {
	const mx = mean(xs);
	const my = mean(ys);
	const cov = mean(xs.map((x, i) => (x - mx) * ((ys[i] ?? 0) - my)));
	return cov / (sd(xs) * sd(ys));
};

describe("teamGoTendency", () => {
	test("is deterministic for a league, team and season", () => {
		const key = { lid: 3, tid: 12, season: 2026 };
		assert.strictEqual(teamGoTendency(key), teamGoTendency({ ...key }));
	});

	test("differs across leagues, teams and seasons", () => {
		const base = teamGoTendency({ lid: 3, tid: 12, season: 2026 });
		assert.notStrictEqual(
			base,
			teamGoTendency({ lid: 4, tid: 12, season: 2026 }),
		);
		assert.notStrictEqual(
			base,
			teamGoTendency({ lid: 3, tid: 13, season: 2026 }),
		);
		assert.notStrictEqual(
			base,
			teamGoTendency({ lid: 3, tid: 12, season: 2027 }),
		);
	});

	test("adjacent teams and adjacent leagues are not correlated", () => {
		const base = sample(SEASON);
		const nextTeam = base.slice(1);
		const otherLeague = Array.from({ length: TEAMS }, (_, tid) =>
			teamGoTendency({ lid: 8, tid, season: SEASON }),
		);
		assert.closeTo(
			correlation(base.slice(0, -1), nextTeam),
			0,
			MAX_CROSS_CORRELATION,
		);
		assert.closeTo(correlation(base, otherLeague), 0, MAX_CROSS_CORRELATION);
	});

	test("spread across teams matches the NFL measurement", () => {
		const values = sample(SEASON);
		assert.closeTo(mean(values), 0, 0.02);
		assert.closeTo(sd(values), TENDENCY_SD, 0.015);
		assert.isBelow(TENDENCY_SD, TEAM_GO_TENDENCY_SD);
	});

	test("persists from one season to the next as measured", () => {
		const r = correlation(sample(SEASON), sample(SEASON + 1));
		assert.closeTo(r, TEAM_GO_TENDENCY_PERSISTENCE, 0.04);
	});

	test("fades over several seasons", () => {
		const far = correlation(sample(SEASON), sample(SEASON + 8));
		const near = correlation(sample(SEASON), sample(SEASON + 1));
		assert.isBelow(far, near);
		assert.isBelow(far, TEAM_GO_TENDENCY_PERSISTENCE ** 8 + 0.05);
	});
});

describe("team tendency in the fourth-down choice", () => {
	const go = (teamTendency: number, goFactor = 1) =>
		fourthDownProbabilities({
			toGo: 3,
			yardsToGoal: 45,
			scoreDiff: 0,
			phase: PHASE_EARLY,
			probMakeFieldGoal: 0.1,
			probMakeFieldGoalAverageKicker: 0.1,
			offenseEdge: 0,
			teamTendency,
			goFactor,
			neverPunt: false,
		});

	test("aggressive teams go for it more and cautious teams less", () => {
		assert.isAbove(go(0.5).go, go(0).go);
		assert.isBelow(go(-0.5).go, go(0).go);
	});

	test("changes only the go share, the kick versus punt split is untouched", () => {
		const a = go(0.6);
		const b = go(-0.6);
		assert.closeTo(
			a.fieldGoal / (a.fieldGoal + a.punt),
			b.fieldGoal / (b.fieldGoal + b.punt),
			1e-9,
		);
	});
});
