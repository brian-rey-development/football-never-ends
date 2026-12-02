import { POSITIONS } from "@fne/football";
import type { CollegePlayer, CollegeRoster } from "../types.ts";
import { last } from "@fne/kernel";
import {
	isPlanPosition,
	PLAN_POSITIONS,
	type PlanPosition,
} from "./positionPlan.ts";

export type RosterPlayer = {
	pid: number;
	ctid: number;
	pos: PlanPosition;
	rating: number;
	// How he plays every position, for when another one borrows him
	ovrs?: Partial<Record<PlanPosition, number>>;
	seasonsPlayed: number;
	redshirted: boolean;
	intakeSeason: number;
};

export type Depth = Record<PlanPosition, number[]>;

export const STARTERS: Record<PlanPosition, number> = {
	QB: 1,
	RB: 1,
	WR: 3,
	TE: 1,
	OL: 5,
	DL: 4,
	LB: 3,
	CB: 2,
	S: 2,
	K: 1,
	P: 1,
};

const SENIORITY_BONUS = 1.5;

// Where a position looks first when it cannot field its starters
const NEAREST_POSITION: Record<PlanPosition, PlanPosition[]> = {
	QB: ["WR", "RB", "S"],
	RB: ["WR", "S", "LB"],
	WR: ["CB", "RB", "TE", "S"],
	TE: ["WR", "OL", "LB"],
	OL: ["DL", "TE", "LB"],
	DL: ["OL", "LB", "TE"],
	LB: ["S", "DL", "RB", "TE"],
	CB: ["S", "WR", "RB"],
	S: ["CB", "LB", "WR"],
	K: ["P", "QB"],
	P: ["K", "QB"],
};

export const depthRating = (p: CollegePlayer, pos: PlanPosition): number =>
	last(p.ratings).ovrs?.[pos] ?? last(p.ratings).ovr;

export const toRosterPlayer = (p: CollegePlayer): RosterPlayer => {
	const pos = last(p.ratings).pos;
	if (!isPlanPosition(pos) || !p.collegeCareer) {
		throw new Error(`Player ${p.pid} cannot be on a college roster`);
	}
	const { ctid, seasonsPlayed, redshirted, intakeSeason } = p.collegeCareer;
	const rating = depthRating(p, pos);
	return {
		pid: p.pid,
		ctid,
		pos,
		rating,
		ovrs: last(p.ratings).ovrs,
		seasonsPlayed,
		redshirted,
		intakeSeason,
	};
};

const score = (p: RosterPlayer) => p.rating + SENIORITY_BONUS * p.seasonsPlayed;

const byScore = (a: RosterPlayer, b: RosterPlayer) =>
	score(b) - score(a) || a.pid - b.pid;

type Groups = Record<PlanPosition, RosterPlayer[]>;

const groupByPosition = (players: RosterPlayer[]) =>
	Object.fromEntries(
		PLAN_POSITIONS.map((pos) => [
			pos,
			players.filter((p) => p.pos === pos).sort(byScore),
		]),
	) as Groups;

const spare = (groups: Groups, pos: PlanPosition) =>
	groups[pos].length - STARTERS[pos];

const donorFor = (groups: Groups, pos: PlanPosition) =>
	[...NEAREST_POSITION[pos], ...PLAN_POSITIONS].find(
		(other) => spare(groups, other) > 0,
	)!;

// The best player who does not start at the donor position moves over
const borrow = (groups: Groups, pos: PlanPosition) => {
	const donor = donorFor(groups, pos);
	const [moved] = groups[donor].splice(STARTERS[donor], 1);
	const rating = moved!.ovrs?.[pos] ?? moved!.rating;
	groups[pos] = [...groups[pos], { ...moved!, rating }].sort(byScore);
};

const assertFieldsTeam = (players: RosterPlayer[]) => {
	const needed = PLAN_POSITIONS.reduce((sum, pos) => sum + STARTERS[pos], 0);
	if (players.length < needed) {
		throw new Error(
			`A roster of ${players.length} is too small to field a team`,
		);
	}
};

export const setDepth = (players: RosterPlayer[]): Depth => {
	assertFieldsTeam(players);
	const groups = groupByPosition(players);
	for (const pos of PLAN_POSITIONS) {
		while (spare(groups, pos) < 0) {
			borrow(groups, pos);
		}
	}
	return Object.fromEntries(
		PLAN_POSITIONS.map((pos) => [pos, groups[pos].map((p) => p.pid)]),
	) as Depth;
};

const isTrueFreshman = (p: RosterPlayer, season: number) =>
	p.intakeSeason === season && p.seasonsPlayed === 0 && !p.redshirted;

// A position keeps its starters and half as many again able to play
const mustPlay = (pos: PlanPosition) =>
	STARTERS[pos] + Math.ceil(STARTERS[pos] / 2);

const shirtsAt = (
	pos: PlanPosition,
	chart: number[],
	sitsOut: (pid: number) => boolean,
) => {
	const spare = chart.length - mustPlay(pos);
	const behind = chart.slice(STARTERS[pos]).filter(sitsOut);
	return spare > 0 ? behind.slice(-spare) : [];
};

// A true freshman who does not start sits his first season out, the deepest first, while his position keeps enough players who can play
export const redshirts = (
	players: RosterPlayer[],
	depth: Depth,
	season: number,
): number[] => {
	const byPid = new Map(players.map((p) => [p.pid, p]));
	return PLAN_POSITIONS.flatMap((pos) =>
		shirtsAt(pos, depth[pos], (pid) => {
			const p = byPid.get(pid)!;
			return p.pos === pos && isTrueFreshman(p, season);
		}),
	);
};

type RecordRow = [
	pid: number,
	ctid: number,
	pos: number,
	depth: number,
	classYear: number,
	redshirt: number,
];

const teamRows = (season: number, players: RosterPlayer[], depth: Depth) => {
	const byPid = new Map(players.map((p) => [p.pid, p]));
	return PLAN_POSITIONS.flatMap((pos) =>
		depth[pos].map((pid, index): RecordRow => {
			const p = byPid.get(pid)!;
			const classYear = season - p.intakeSeason + 1;
			return [
				pid,
				p.ctid,
				POSITIONS.indexOf(pos),
				index,
				classYear,
				Number(p.redshirted),
			];
		}),
	);
};

export const buildRosterRecord = (
	season: number,
	rosters: Map<number, RosterPlayer[]>,
	depths: Map<number, Depth>,
): CollegeRoster => {
	const ctids = [...rosters.keys()].sort((a, b) => a - b);
	const rows = ctids.flatMap((ctid) =>
		teamRows(season, rosters.get(ctid)!, depths.get(ctid)!),
	);
	const column = (index: number) => rows.map((row) => row[index]!);
	return {
		season,
		pid: Int32Array.from(column(0)),
		ctid: Uint8Array.from(column(1)),
		pos: Uint8Array.from(column(2)),
		depth: Uint8Array.from(column(3)),
		classYear: Uint8Array.from(column(4)),
		redshirt: Uint8Array.from(column(5)),
	};
};
