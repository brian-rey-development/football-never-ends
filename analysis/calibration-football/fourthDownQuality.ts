import {
	boundedLogit,
	fourthDownGoPhase,
	fourthDownValueGap,
	valueModelApplies,
	type FourthDownValueTables,
} from "@fne/football/sim";
import { logistic } from "@fne/kernel";
import { solveShift } from "./calibration.ts";
import { NFL_PERIODS } from "./constants.ts";
import type { Table } from "./counts.ts";
import type { Decision } from "./fourthDownDecisions.ts";
import { cellOf, rateIn } from "./fourthDownTables.ts";
import { correlation } from "./teamAggressiveness.ts";

const NEWTON_STEPS = 40;
const SHOWN_SKILLS = [-2, 0, 1, 2];
const PERCENT = 100;

type Valued = {
	team: string;
	season: number;
	go: number;
	// Log-odds of going that the fitted table gives the spot
	offset: number;
	gap: number;
};

type TeamEstimate = {
	team: string;
	season: number;
	slope: number;
	information: number;
};

export type QualityFit = {
	slopeSd: number;
	centre: number;
	leagueSlope: number;
	rows: readonly Valued[];
	teams: readonly TeamEstimate[];
};

const valued = (
	d: Decision,
	goTable: Table,
	tables: FourthDownValueTables,
): Valued[] => {
	if (!d.spot || !valueModelApplies(d.quarter, NFL_PERIODS)) {
		return [];
	}
	const gap = fourthDownValueGap(d.spot, tables);
	if (gap === undefined) {
		return [];
	}
	const offset = boundedLogit(rateIn(goTable, cellOf(d, fourthDownGoPhase)));
	const go = d.choice === "go" ? 1 : 0;
	return [{ team: d.team, season: d.season, go, offset, gap }];
};

const sum = <T>(rows: readonly T[], of: (row: T) => number) =>
	rows.reduce((total, row) => total + of(row), 0);

const weightOf = (p: number) => p * (1 - p);

const valueCentre = (rows: readonly Valued[]) =>
	sum(rows, (r) => weightOf(logistic(r.offset)) * r.gap) /
	sum(rows, (r) => weightOf(logistic(r.offset)));

// One Newton step of the NFL's intercept and slope on the value of going, over what the table expects
const newtonStep = (
	rows: readonly Valued[],
	[intercept, slope]: readonly [number, number],
): [number, number] => {
	const terms = rows.map(({ offset, gap, go }) => {
		const p = logistic(offset + intercept + slope * gap);
		return { error: go - p, weight: weightOf(p), gap };
	});
	const g0 = sum(terms, (t) => t.error);
	const g1 = sum(terms, (t) => t.error * t.gap);
	const h00 = sum(terms, (t) => t.weight);
	const h01 = sum(terms, (t) => t.weight * t.gap);
	const h11 = sum(terms, (t) => t.weight * t.gap ** 2);
	const det = h00 * h11 - h01 ** 2;
	return [
		intercept + (h11 * g0 - h01 * g1) / det,
		slope + (h00 * g1 - h01 * g0) / det,
	];
};

const fitLeagueSlope = (rows: readonly Valued[]) => {
	let fit: [number, number] = [0, 0];
	for (let step = 0; step < NEWTON_STEPS; step += 1) {
		fit = newtonStep(rows, fit);
	}
	return fit[1];
};

// How much steeper than the league one team season follows the value, with its own go tendency taken out first
const teamEstimate = (
	rows: readonly Valued[],
	leagueSlope: number,
	centre: number,
): TeamEstimate => {
	const base = rows.map((r) => r.offset + leagueSlope * (r.gap - centre));
	const shift = solveShift(
		base.map(logistic),
		sum(rows, (r) => r.go),
	);
	const terms = rows.map((r, i) => {
		const p = logistic(base[i]! + shift);
		return { error: r.go - p, weight: weightOf(p), gap: r.gap };
	});
	const information =
		sum(terms, (t) => t.weight * t.gap ** 2) -
		sum(terms, (t) => t.weight * t.gap) ** 2 / sum(terms, (t) => t.weight);
	const slope = sum(terms, (t) => t.error * t.gap) / information;
	return { team: rows[0]!.team, season: rows[0]!.season, slope, information };
};

// DerSimonian and Laird's estimate of the spread between groups once each one's sampling noise is removed
const trueSd = (teams: readonly TeamEstimate[]) => {
	const total = sum(teams, (t) => t.information);
	const mean = sum(teams, (t) => t.information * t.slope) / total;
	const q = sum(teams, (t) => t.information * (t.slope - mean) ** 2);
	const scale = total - sum(teams, (t) => t.information ** 2) / total;
	return Math.sqrt(Math.max(0, (q - (teams.length - 1)) / scale));
};

export const fitQuality = (
	decisions: readonly Decision[],
	goTable: Table,
	tables: FourthDownValueTables,
): QualityFit => {
	const rows = decisions.flatMap((d) => valued(d, goTable, tables));
	const centre = valueCentre(rows);
	const leagueSlope = fitLeagueSlope(rows);
	const groups = Map.groupBy(rows, (r) => `${r.team}/${r.season}`);
	const teams = [...groups.values()].map((own) =>
		teamEstimate(own, leagueSlope, centre),
	);
	return { slopeSd: trueSd(teams), centre, leagueSlope, rows, teams };
};

const nextSeasonCorrelation = (teams: readonly TeamEstimate[]) => {
	const slopes = new Map(teams.map((t) => [`${t.team}/${t.season}`, t.slope]));
	const pairs = teams.flatMap((t) => {
		const later = slopes.get(`${t.team}/${t.season + 1}`);
		return later === undefined ? [] : [[t.slope, later] as const];
	});
	const r = correlation(
		pairs.map(([a]) => a),
		pairs.map(([, b]) => b),
	);
	return { r, pairs: pairs.length };
};

// What a coach this many standard deviations from the norm does on the same NFL downs: how often he goes, how many calls change and what that is worth
const effectOf = (
	{ rows, teams, slopeSd, centre }: QualityFit,
	skill: number,
) => {
	const calls = rows.map((r) => {
		const neutral = logistic(r.offset);
		const p = logistic(r.offset + slopeSd * skill * (r.gap - centre));
		return { p, moved: p - neutral, gap: r.gap };
	});
	return {
		goShare: (PERCENT * sum(calls, (c) => c.p)) / calls.length,
		changed: sum(calls, (c) => Math.abs(c.moved)) / teams.length,
		wins: sum(calls, (c) => (c.moved * c.gap) / PERCENT) / teams.length,
	};
};

export const logQuality = (fit: QualityFit) => {
	const { r, pairs } = nextSeasonCorrelation(fit.teams);
	console.log(
		`Fourth downs valued before the final period: ${fit.rows.length} in ${fit.teams.length} team seasons. League slope ${fit.leagueSlope.toFixed(3)} per point, centre ${fit.centre.toFixed(3)}, true SD of the slope ${fit.slopeSd.toFixed(3)}, same team next season r ${r.toFixed(3)} over ${pairs}`,
	);
	for (const skill of SHOWN_SKILLS) {
		const { goShare, changed, wins } = effectOf(fit, skill);
		console.log(
			`  game management ${skill} SD: go ${goShare.toFixed(2)}%, ${changed.toFixed(1)} calls and ${wins.toFixed(3)} wins per team season (first three quarters)`,
		);
	}
};
