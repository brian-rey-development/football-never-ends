import type { CollegeStanding } from "../types.ts";
import type { PlanPosition } from "../roster/positionPlan.ts";

export type TeamTotals = {
	games: number;
	won: number;
	pf: number;
	pa: number;
	rusYds: number;
	pssYds: number;
	sacksAllowed: number;
	pssAtt: number;
	rus: number;
};

export type Person = {
	pid: number;
	name: string;
	pos: PlanPosition;
	ctid: number;
};

type Weights = Record<string, number>;

const RECEIVING: Weights = { recYds: 0.1, rec: 0.5, recTD: 6, fmbLost: -3 };

const defense = (tackle: number, sack: number, pssDef: number): Weights => ({
	defTckSolo: tackle,
	defTckAst: tackle / 2,
	defSk: sack,
	defInt: 6,
	defPssDef: pssDef,
	defFmbFrc: 3,
});

// Passing yards, touchdowns and turnovers are valued per play, and each attempt costs the yards of an average one so that efficiency counts beside volume
const WEIGHTS: Record<PlanPosition, Weights> = {
	QB: {
		pssYds: 0.04,
		pssTD: 4,
		pssInt: -4,
		pss: -0.24,
		rusYds: 0.1,
		rusTD: 6,
		fmbLost: -3,
	},
	RB: { rusYds: 0.1, rusTD: 6, ...RECEIVING },
	WR: RECEIVING,
	TE: RECEIVING,
	OL: {},
	DL: defense(1, 5, 1),
	LB: defense(1, 4, 1.5),
	CB: defense(1, 4, 2),
	S: defense(1, 4, 1.5),
	K: { xp: 1.2, xpa: -0.7 },
	P: { pntYds: 0.1, pnt: -3.8, pntIn20: 0.5, pntTB: -0.5, pntBlk: -3 },
};

const FIELD_GOAL = { made: 3, tried: -1.5 };
const FIELD_GOAL_DISTANCES = [0, 20, 30, 40, 50];

// The engine counts field goals by distance and keeps no total
export const fieldGoals = (totals: Record<string, number>) => ({
	made: FIELD_GOAL_DISTANCES.reduce(
		(sum, yards) => sum + (totals[`fg${yards}`] ?? 0),
		0,
	),
	tried: FIELD_GOAL_DISTANCES.reduce(
		(sum, yards) => sum + (totals[`fga${yards}`] ?? 0),
		0,
	),
});

const kickScore = (totals: Record<string, number>) => {
	const { made, tried } = fieldGoals(totals);
	return (
		FIELD_GOAL.made * made +
		FIELD_GOAL.tried * tried +
		weighted(WEIGHTS.K, totals)
	);
};

// A lineman's start is worth one point, moved up by how well his team runs and down by how often it lets its passer be sacked
const LINE = { start: 1, yardsPerCarry: 0.3, sackRate: 4 };

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

const weighted = (weights: Weights, totals: Record<string, number>) =>
	Object.entries(weights).reduce(
		(sum, [key, weight]) => sum + weight * (totals[key] ?? 0),
		0,
	);

const lineScore = (totals: Record<string, number>, team: TeamTotals) => {
	const quality =
		LINE.start +
		LINE.yardsPerCarry * ratio(team.rusYds, team.rus) -
		LINE.sackRate * ratio(team.sacksAllowed, team.pssAtt);
	return (totals.gs ?? 0) * Math.max(0, quality);
};

export const productionScore = (
	pos: PlanPosition,
	totals: Record<string, number>,
	team: TeamTotals,
): number => {
	if (pos === "OL") {
		return lineScore(totals, team);
	}
	return pos === "K" ? kickScore(totals) : weighted(WEIGHTS[pos], totals);
};

const sumOf = (
	players: Person[],
	totals: Map<number, Record<string, number>>,
	key: string,
) => players.reduce((sum, p) => sum + (totals.get(p.pid)?.[key] ?? 0), 0);

export const teamTotals = (
	ctid: number,
	people: Person[],
	totals: Map<number, Record<string, number>>,
	standing: CollegeStanding,
): TeamTotals => {
	const mine = people.filter((p) => p.ctid === ctid);
	return {
		games: standing.won + standing.lost,
		won: standing.won,
		pf: standing.pf,
		pa: standing.pa,
		rusYds: sumOf(mine, totals, "rusYds"),
		pssYds: sumOf(mine, totals, "pssYds"),
		sacksAllowed: sumOf(mine, totals, "pssSk"),
		pssAtt: sumOf(mine, totals, "pss"),
		rus: sumOf(mine, totals, "rus"),
	};
};

// The totals of every standing's team, with the players grouped by program once
export const teamTotalsOf = (
	people: Person[],
	totals: Map<number, Record<string, number>>,
	standings: CollegeStanding[],
) => {
	const byProgram = Map.groupBy(people, (p) => p.ctid);
	return new Map(
		standings.map((row) => [
			row.ctid,
			teamTotals(row.ctid, byProgram.get(row.ctid) ?? [], totals, row),
		]),
	);
};
