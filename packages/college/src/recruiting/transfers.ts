import { realGaussWith, type Rng } from "@fne/kernel";
import type { CollegePlayer, CollegeTeam } from "../types.ts";
import { ELIGIBILITY } from "../draft/departure.ts";
import {
	type Depth,
	type RosterPlayer,
	setDepth,
	STARTERS,
	toRosterPlayer,
} from "../roster/depth.ts";
import { fit } from "./matching.ts";
import {
	PLAN_POSITIONS,
	type PlanPosition,
	POSITION_PLAN,
} from "../roster/positionPlan.ts";

export type TransferReason = "blocked" | "up" | "coach";

export type TransferMove = {
	pid: number;
	fromCtid: number;
	toCtid: number;
	reason: TransferReason;
};

export type TransferRules = {
	blockedRate: number;
	upRate: number;
	coachRate: number;
	upPrestigeGap: number;
	starShare: number;
};

export const TRANSFER_RULES: TransferRules = {
	blockedRate: 0.5,
	upRate: 0.5,
	coachRate: 0.5,
	upPrestigeGap: 15,
	starShare: 0.15,
};

export const MIN_ROSTER = PLAN_POSITIONS.reduce(
	(sum, pos) => sum + STARTERS[pos],
	0,
);

// Weights of matching.ts for a recruit, restated for a player who already knows he will start
const PRESTIGE_WEIGHT = 1;
const FIT_WEIGHT = 0.6;
const REGION_WEIGHT = 0.3;
const NOISE = 0.35;
const MAX_PRESTIGE = 100;
// Restates the seniority bonus of the depth chart, and the tests check that a mover does start
const SENIORITY_BONUS = 1.5;

// The seam for the character project, which adds its term to each rate
const characterTerm = () => 0;

type Counts = Record<PlanPosition, number>;

type TransferProgram = {
	team: CollegeTeam;
	players: Map<number, RosterPlayer>;
	depth: Depth;
	// The score of the weakest starter at each position, which a newcomer has to beat. A newcomer does not push out one who arrived before him, so the bar is out of reach when that starter is one.
	bar: Counts;
	held: Counts;
	arrived: Set<number>;
};

type Context = {
	programs: Map<number, TransferProgram>;
	rows: Map<number, CollegePlayer>;
	cutoffs: Counts;
	rules: TransferRules;
	season: number;
};

const byPosition = <T>(make: (pos: PlanPosition) => T) =>
	Object.fromEntries(PLAN_POSITIONS.map((pos) => [pos, make(pos)])) as Record<
		PlanPosition,
		T
	>;

const ratingAt = (p: RosterPlayer, pos: PlanPosition) =>
	p.pos === pos ? p.rating : (p.ovrs?.[pos] ?? p.rating);

const scoreAt = (p: RosterPlayer, pos: PlanPosition) =>
	ratingAt(p, pos) + SENIORITY_BONUS * p.seasonsPlayed;

const eligibilityLeft = (p: RosterPlayer) => ELIGIBILITY - p.seasonsPlayed;

const arrivalCap = (pos: PlanPosition) => Math.ceil(STARTERS[pos] / 2);

const build = (
	team: CollegeTeam,
	players: Map<number, RosterPlayer>,
	arrived: Set<number> = new Set(),
): TransferProgram => {
	const roster = [...players.values()];
	const depth = setDepth(roster);
	const bar = (pos: PlanPosition) => {
		const pid = depth[pos][STARTERS[pos] - 1]!;
		return arrived.has(pid) ? Infinity : scoreAt(players.get(pid)!, pos);
	};
	return {
		team,
		players,
		depth,
		arrived,
		bar: byPosition(bar),
		held: byPosition((pos) => roster.filter((p) => p.pos === pos).length),
	};
};

const arrivalsAt = (program: TransferProgram, pos: PlanPosition) =>
	[...program.arrived].filter((pid) => program.players.get(pid)!.pos === pos)
		.length;

const rostersOf = (players: CollegePlayer[]) => {
	const rosters = new Map<number, Map<number, RosterPlayer>>();
	for (const row of players) {
		const p = toRosterPlayer(row);
		const roster = rosters.get(p.ctid) ?? new Map<number, RosterPlayer>();
		rosters.set(p.ctid, roster.set(p.pid, p));
	}
	return rosters;
};

const fieldingPrograms = (players: CollegePlayer[], teams: CollegeTeam[]) => {
	const rosters = rostersOf(players);
	const fielding = teams.filter(
		(team) => (rosters.get(team.ctid)?.size ?? 0) >= MIN_ROSTER,
	);
	return new Map(
		fielding
			.sort((a, b) => a.ctid - b.ctid)
			.map((team) => [team.ctid, build(team, rosters.get(team.ctid)!)]),
	);
};

const startersAt = (program: TransferProgram, pos: PlanPosition) =>
	program.depth[pos]
		.slice(0, STARTERS[pos])
		.map((pid) => program.players.get(pid)!)
		.filter((p) => p.pos === pos);

// The rating that puts a starter among the best of his position in the country
const starCutoffs = (programs: Map<number, TransferProgram>, share: number) =>
	byPosition((pos) => {
		const ratings = [...programs.values()]
			.flatMap((program) => startersAt(program, pos))
			.map((p) => p.rating)
			.sort((a, b) => b - a);
		const index = Math.max(0, Math.ceil(ratings.length * share) - 1);
		return ratings[index] ?? Infinity;
	});

const isBlocked = (program: TransferProgram, p: RosterPlayer) => {
	const ahead = program.players.get(
		program.depth[p.pos][STARTERS[p.pos] - 1]!,
	)!;
	return eligibilityLeft(ahead) >= eligibilityLeft(p);
};

const reasonFor = (
	program: TransferProgram,
	p: RosterPlayer,
	context: Context,
): TransferReason | undefined => {
	if (program.team.regime.startSeason === context.season + 1) {
		return "coach";
	}
	const index = program.depth[p.pos].indexOf(p.pid);
	if (index < 0) {
		return undefined;
	}
	if (index < STARTERS[p.pos]) {
		return p.rating >= context.cutoffs[p.pos] ? "up" : undefined;
	}
	return isBlocked(program, p) ? "blocked" : undefined;
};

const rateOf = (reason: TransferReason, rules: TransferRules) => {
	const rates = {
		blocked: rules.blockedRate,
		up: rules.upRate,
		coach: rules.coachRate,
	};
	return rates[reason] + characterTerm();
};

const canTake = (
	dest: TransferProgram,
	origin: TransferProgram,
	p: RosterPlayer,
	reason: TransferReason,
	rules: TransferRules,
) =>
	dest.team.ctid !== origin.team.ctid &&
	(reason !== "up" ||
		dest.team.prestige >= origin.team.prestige + rules.upPrestigeGap) &&
	arrivalsAt(dest, p.pos) < arrivalCap(p.pos) &&
	dest.held[p.pos] < POSITION_PLAN[p.pos] &&
	scoreAt(p, p.pos) > dest.bar[p.pos];

const homeState = (row: CollegePlayer) => row.born.loc.split(",")[0];

const utility = (
	rng: Rng,
	row: CollegePlayer,
	pos: PlanPosition,
	team: CollegeTeam,
) =>
	(PRESTIGE_WEIGHT * team.prestige) / MAX_PRESTIGE +
	FIT_WEIGHT * fit(team, pos) +
	(homeState(row) === team.state ? REGION_WEIGHT : 0) +
	realGaussWith(rng, 0, NOISE);

const destinationFor = (
	rng: Rng,
	context: Context,
	origin: TransferProgram,
	p: RosterPlayer,
	reason: TransferReason,
) => {
	const options = [...context.programs.values()].filter((dest) =>
		canTake(dest, origin, p, reason, context.rules),
	);
	const row = context.rows.get(p.pid)!;
	const values = options.map((dest) => utility(rng, row, p.pos, dest.team));
	return options[values.indexOf(Math.max(...values))];
};

const settle = (
	programs: Map<number, TransferProgram>,
	origin: TransferProgram,
	dest: TransferProgram,
	p: RosterPlayer,
) => {
	const left = new Map(origin.players);
	left.delete(p.pid);
	const joined = new Map(dest.players);
	joined.set(p.pid, { ...p, ctid: dest.team.ctid });
	const arrived = new Set(dest.arrived).add(p.pid);
	programs.set(origin.team.ctid, build(origin.team, left, origin.arrived));
	programs.set(dest.team.ctid, build(dest.team, joined, arrived));
};

const consider = (
	rng: Rng,
	context: Context,
	p: RosterPlayer,
): TransferMove | undefined => {
	const origin = context.programs.get(p.ctid)!;
	if (origin.players.size <= MIN_ROSTER) {
		return undefined;
	}
	const reason = reasonFor(origin, p, context);
	if (!reason || rng() >= rateOf(reason, context.rules)) {
		return undefined;
	}
	const dest = destinationFor(rng, context, origin, p, reason);
	if (!dest) {
		return undefined;
	}
	settle(context.programs, origin, dest, p);
	return { pid: p.pid, fromCtid: p.ctid, toCtid: dest.team.ctid, reason };
};

const byRating = (a: RosterPlayer, b: RosterPlayer) =>
	b.rating - a.rating || a.pid - b.pid;

// `season` is the season that just ended
export const chooseTransfers = (
	rng: Rng,
	players: CollegePlayer[],
	teams: CollegeTeam[],
	season: number,
	rules: TransferRules = TRANSFER_RULES,
): TransferMove[] => {
	const programs = fieldingPrograms(players, teams);
	const context: Context = {
		programs,
		rows: new Map(players.map((row) => [row.pid, row])),
		cutoffs: starCutoffs(programs, rules.starShare),
		rules,
		season,
	};
	const candidates = [...programs.values()]
		.flatMap((program) => [...program.players.values()])
		.sort(byRating);
	return candidates.flatMap((p) => consider(rng, context, p) ?? []);
};
