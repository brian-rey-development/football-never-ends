import { CollegeStream, clamp } from "@fne/kernel";
import { POSITION_COUNTS } from "@fne/football";
import type {
	CollegePlayer,
	CollegeRoster,
	CollegeSeasonRow,
	CollegeTeam,
} from "../types.ts";
import { last } from "@fne/kernel";
import {
	advisoryOf,
	careerOf,
	type DeclareFacts,
	declareLogOdds,
	declares,
	eligibleEarly,
	errorFrom,
	leavesNow,
	type Outlook,
	outlookOf,
	uniformFor,
	yearsLeft,
} from "./departure.ts";
import { STARTERS } from "../roster/depth.ts";
import {
	isPlanPosition,
	PLAN_POSITIONS,
	type PlanPosition,
	POSITION_PLAN,
	ROSTER_SIZE,
} from "../roster/positionPlan.ts";

// Real drafts take about 7% of their picks from outside the top tier, and the pro generator supplies that part of a pool
export const SMALL_SCHOOL_SHARE = 0.07;

// A draft takes positions in about the shares of a pro roster, which is also how the pro generator draws them. Without this the pool would follow raw value, and overall is not on one scale across positions.
const ROSTER_SPOTS = PLAN_POSITIONS.reduce(
	(sum, pos) => sum + POSITION_COUNTS[pos],
	0,
);
// The count of a position in a real draft moves from year to year by about this much of what chance alone would give
const MIX_NOISE = 0.6;
const REFERENCE_CLASS = 224;
const LEAST_MIX_FACTOR = 0.25;
const UNIFORM_SD = Math.sqrt(1 / 12);
// A player at no position of the plan is taken after everyone else
const NO_SHARE = Number.EPSILON;
const LONG_INJURY_GAMES = 4;
const INJURY_HISTORY = 2;
// The advisory board reads the market's ranking with an error of about a quarter of the rank
const ADVISORY_NOISE = 0.25;
const MOST_CROWDED = 1;
const OUTLOOK_WEIGHT: Record<Outlook, number> = {
	declare: 0.8,
	undecided: 0.4,
	return: 0.1,
};
// For a draft after the coming one, where no outlook exists yet. A quarter of a class leaves a year early.
const LATER_SENIOR_WEIGHT = 0.75;
const LATER_EARLY_WEIGHT = 0.25;

// What the league worker knows and the college world does not
export type DraftContext<P extends CollegePlayer = CollegePlayer> = {
	// The public market view of a player
	value: (p: P) => number;
	// Places left in the pool of this draft
	room: number;
	// Size of the undrafted class
	undrafted: number;
	// Pro teams, which is the length of a round
	teams: number;
};

export type CollegeView<P extends CollegePlayer = CollegePlayer> = {
	players: P[];
	season: number;
	seed: number;
	// A player's place at his position on his program's depth chart, the starter being 0
	depthOf: (pid: number) => number | undefined;
	// How strong a program is, from 0 to 1
	strengthOf: (ctid: number) => number;
};

const PRESTIGE_MAX = 100;
const NEUTRAL_STRENGTH = 0.5;

const depthsOf = (roster: CollegeRoster | undefined) =>
	new Map(
		roster ? Array.from(roster.pid, (pid, i) => [pid, roster.depth[i]!]) : [],
	);

// The view of a season from what the world stores: its players, its roster record and its programs
export const collegeViewOf = <P extends CollegePlayer>(
	players: P[],
	season: number,
	seed: number,
	roster: CollegeRoster | undefined,
	teams: CollegeTeam[],
): CollegeView<P> => {
	const depths = depthsOf(roster);
	const strengths = new Map(
		teams.map((team) => [team.ctid, team.prestige / PRESTIGE_MAX]),
	);
	return {
		players,
		season,
		seed,
		depthOf: (pid) => depths.get(pid),
		strengthOf: (ctid) => strengths.get(ctid) ?? NEUTRAL_STRENGTH,
	};
};

export type Departure<P extends CollegePlayer = CollegePlayer> = {
	pool: P[];
	undrafted: P[];
	gone: P[];
	stays: P[];
};

type Valued<P extends CollegePlayer = CollegePlayer> = { p: P; value: number };

// The share of a class each position takes
export type Mix = Record<PlanPosition, number>;

export const USUAL_MIX = Object.fromEntries(
	PLAN_POSITIONS.map((pos) => [pos, POSITION_COUNTS[pos] / ROSTER_SPOTS]),
) as Mix;

type Board<P extends CollegePlayer = CollegePlayer> = {
	now: Valued<P>[];
	early: Valued<P>[];
	mix: Mix;
	// Log-odds of declaring, for the early candidates
	odds: Map<number, number>;
};

const byValue = (a: Valued, b: Valued) =>
	b.value - a.value || a.p.pid - b.p.pid;

const valued = <P extends CollegePlayer>(
	players: P[],
	context: Pick<DraftContext<P>, "value">,
): Valued<P>[] => players.map((p) => ({ p, value: context.value(p) }));

const positionOf = (p: CollegePlayer): PlanPosition | undefined => {
	const pos = p.pos ?? last(p.ratings)?.pos;
	return pos !== undefined && isPlanPosition(pos) ? pos : undefined;
};

const mixFactor = (
	view: Pick<CollegeView, "seed" | "season">,
	pos: PlanPosition,
	index: number,
) => {
	const u = uniformFor(view.seed, view.season, index, CollegeStream.mix);
	const spread = MIX_NOISE / Math.sqrt(REFERENCE_CLASS * USUAL_MIX[pos]);
	return Math.max(LEAST_MIX_FACTOR, 1 + (spread * (u - 0.5)) / UNIFORM_SD);
};

// The mix of the class that leaves after this season, which is the usual one moved a little for each position
export const mixOf = (view: Pick<CollegeView, "seed" | "season">) =>
	Object.fromEntries(
		PLAN_POSITIONS.map((pos, index) => [
			pos,
			USUAL_MIX[pos] * mixFactor(view, pos, index),
		]),
	) as Mix;

type Placed<T> = { entry: T; standing: number };

// Where each player of one position stands in a class: how much of the class is gone when its share of the position reaches him
const placedAt = <T extends Valued & { weight?: number }>(
	group: T[],
	share: number,
): Placed<T>[] => {
	let before = 0;
	return [...group].sort(byValue).map((entry) => {
		const weight = entry.weight ?? 1;
		const standing = (before + weight / 2) / share;
		before += weight;
		return { entry, standing };
	});
};

// The order a draft would take a list of players in, the best of each position first and the positions in the shares of the mix
export const draftOrder = <T extends Valued & { weight?: number }>(
	entries: T[],
	mix: Mix,
): T[] => {
	const groups = Map.groupBy(entries, (v) => positionOf(v.p));
	return [...groups]
		.flatMap(([pos, group]) =>
			placedAt(group, pos === undefined ? NO_SHARE : mix[pos]),
		)
		.sort((a, b) => a.standing - b.standing || byValue(a.entry, b.entry))
		.map((placed) => placed.entry);
};

const seenRank = (
	view: Pick<CollegeView, "seed" | "season">,
	pid: number,
	rank: number,
) => {
	const u = uniformFor(view.seed, view.season, pid, CollegeStream.advisory);
	return rank * Math.exp(ADVISORY_NOISE * errorFrom(u));
};

const advisoryRanks = (
	draftable: Valued[],
	view: Pick<CollegeView, "seed" | "season">,
) =>
	new Map(
		draftable.map((v, index) => [v.p.pid, seenRank(view, v.p.pid, index + 1)]),
	);

const bounded = (value: number) => clamp(value, -MOST_CROWDED, MOST_CROWDED);

// How many players of a position could leave this year, against the share that position has of a college roster
const crowdingOf = (draftable: Valued[]) => {
	const counts = Map.groupBy(draftable, (v) => positionOf(v.p));
	return (pos: PlanPosition | undefined) => {
		if (pos === undefined) {
			return 0;
		}
		const usual = (draftable.length * POSITION_PLAN[pos]) / ROSTER_SIZE;
		return bounded((counts.get(pos)?.length ?? 0) / usual - 1);
	};
};

const longInjury = (row: CollegeSeasonRow | undefined) =>
	row?.injuries.some((injury) => injury.games >= LONG_INJURY_GAMES) ?? false;

const hurtOf = (p: CollegePlayer, season: number) => {
	const rows = careerOf(p).seasons;
	return (
		longInjury(rows.find((row) => row.season === season)) ||
		rows.filter(longInjury).length >= INJURY_HISTORY
	);
};

const startsOf = (p: CollegePlayer, view: Pick<CollegeView, "depthOf">) => {
	const depth = view.depthOf(p.pid);
	const pos = positionOf(p);
	return depth !== undefined && pos !== undefined && depth < STARTERS[pos];
};

type Reading = {
	ranks: Map<number, number>;
	crowding: (pos: PlanPosition | undefined) => number;
};

const factsOf = (
	p: CollegePlayer,
	view: CollegeView,
	teams: number,
	reading: Reading,
): DeclareFacts => ({
	advisory: advisoryOf(reading.ranks.get(p.pid)!, teams),
	crowding: reading.crowding(positionOf(p)),
	hurt: hurtOf(p, view.season),
	starts: startsOf(p, view),
	programStrength: view.strengthOf(careerOf(p).ctid),
	age: view.season - p.born.year,
	yearsLeft: yearsLeft(p, view.season),
});

// The players a draft after `season` could take, those who leave now and those who may declare early
export const draftCandidates = <P extends CollegePlayer>(
	players: readonly P[],
	season: number,
) => players.filter((p) => leavesNow(p, season) || eligibleEarly(p, season));

const boardOf = <P extends CollegePlayer>(
	view: CollegeView<P>,
	context: DraftContext<P>,
): Board<P> => {
	const { players, season } = view;
	const now = valued(
		players.filter((p) => leavesNow(p, season)),
		context,
	);
	const early = valued(
		players.filter((p) => eligibleEarly(p, season)),
		context,
	);
	const mix = mixOf(view);
	const draftable = draftOrder([...now, ...early], mix);
	const reading = {
		ranks: advisoryRanks(draftable, view),
		crowding: crowdingOf(draftable),
	};
	const oddsOf = (p: CollegePlayer) =>
		declareLogOdds(factsOf(p, view, context.teams, reading));
	return {
		now,
		early,
		mix,
		odds: new Map(early.map((v) => [v.p.pid, oddsOf(v.p)])),
	};
};

const drawFor = (
	view: Pick<CollegeView, "seed" | "season">,
	pid: number,
	salt: string,
) => uniformFor(view.seed, view.season, pid, salt);

const declared = <P extends CollegePlayer>(
	board: Board<P>,
	view: Pick<CollegeView, "seed" | "season">,
) =>
	board.early.filter((v) =>
		declares(
			board.odds.get(v.p.pid)!,
			drawFor(view, v.p.pid, CollegeStream.declare),
		),
	);

// The user has an interest in him, so he is in the pool whatever the market thinks
const isProtected = (p: CollegePlayer) =>
	(p.watch ?? 0) > 0 || (p.scoutingReports?.length ?? 0) > 0;

const split = <P extends CollegePlayer>(
	leavers: Valued<P>[],
	context: DraftContext<P>,
	mix: Mix,
) => {
	const order = draftOrder(leavers, mix);
	if (context.room <= 0) {
		return { pool: [], rest: order };
	}
	const kept = order.filter((v) => isProtected(v.p));
	const open = order.filter((v) => !isProtected(v.p));
	const free = Math.max(0, context.room - kept.length);
	return { pool: [...kept, ...open.slice(0, free)], rest: open.slice(free) };
};

const playersOf = <P extends CollegePlayer>(list: Valued<P>[]) =>
	list.map((v) => v.p);

// Who leaves after `season`, and where each of them goes. A decision about one player uses his own draw, so it does not change with the order or the number of the others.
export const chooseDeparture = <P extends CollegePlayer>(
	view: CollegeView<P>,
	context: DraftContext<P>,
): Departure<P> => {
	const board = boardOf(view, context);
	const leavers = [...board.now, ...declared(board, view)];
	const leaving = new Set(leavers.map((v) => v.p.pid));
	const { pool, rest } = split(leavers, context, board.mix);
	return {
		pool: playersOf(pool),
		undrafted: playersOf(rest.slice(0, context.undrafted)),
		gone: playersOf(rest.slice(context.undrafted)),
		stays: view.players.filter((p) => !leaving.has(p.pid)),
	};
};

const outlooksOf = (board: Board, view: Pick<CollegeView, "seed" | "season">) =>
	new Map(
		board.early.map((v) => [
			v.p.pid,
			outlookOf(
				board.odds.get(v.p.pid)!,
				drawFor(view, v.p.pid, CollegeStream.outlook),
			),
		]),
	);

// What the public expects of each player who may leave early
export const outlooks = <P extends CollegePlayer>(
	view: CollegeView<P>,
	context: DraftContext<P>,
) => outlooksOf(boardOf(view, context), view);

// Where a player who could leave after this season stands in public: in his last season, or what is expected of an underclassman
export type Standing = "final" | Outlook;

export type PublicEntry<P extends CollegePlayer = CollegePlayer> = Valued<P> & {
	standing: Standing;
};

// Everyone who could be in the draft after this season, in the order a draft would take them
export const publicBoard = <P extends CollegePlayer>(
	view: CollegeView<P>,
	context: DraftContext<P>,
): PublicEntry<P>[] => {
	const board = boardOf(view, context);
	const seen = outlooksOf(board, view);
	const entries: PublicEntry<P>[] = [
		...board.now.map((v) => ({ ...v, standing: "final" as const })),
		...board.early.map((v) => ({ ...v, standing: seen.get(v.p.pid)! })),
	];
	return draftOrder(entries, board.mix);
};

type Weighted<P extends CollegePlayer = CollegePlayer> = Valued<P> & {
	weight: number;
};

const comingClass = <P extends CollegePlayer>(
	view: CollegeView<P>,
	context: DraftContext<P>,
): Weighted<P>[] => {
	const board = boardOf(view, context);
	const seen = outlooksOf(board, view);
	return [
		...board.now.map((v) => ({ ...v, weight: 1 })),
		...board.early.map((v) => ({
			...v,
			weight: OUTLOOK_WEIGHT[seen.get(v.p.pid)!],
		})),
	];
};

const laterWeight = (p: CollegePlayer, season: number, year: number) => {
	const leaves = season + yearsLeft(p, season);
	if (leaves === year) {
		return LATER_SENIOR_WEIGHT;
	}
	return leaves === year + 1 ? LATER_EARLY_WEIGHT : 0;
};

const laterClass = <P extends CollegePlayer>(
	view: CollegeView<P>,
	year: number,
	context: DraftContext<P>,
): Weighted<P>[] =>
	view.players
		.map((p) => ({ p, weight: laterWeight(p, view.season, year) }))
		.filter((entry) => entry.weight > 0)
		.map((entry) => ({ ...entry, value: context.value(entry.p) }));

// The value expected at each slot, where a player who may not come fills only part of one
const slotValues = (entries: Weighted[], slots: number, mix: Mix) => {
	const values: number[] = [];
	let filled = 0;
	for (const entry of draftOrder(entries, mix)) {
		filled += entry.weight;
		while (values.length < slots && values.length + 1 <= filled) {
			values.push(entry.value);
		}
	}
	return values.sort((a, b) => b - a);
};

// Small-school prospects are expected to be worth what the class is worth, spread evenly through it
const withSmallSchools = (values: number[], size: number) => {
	const share = SMALL_SCHOOL_SHARE / (1 - SMALL_SCHOOL_SHARE);
	const extra = Math.min(
		size - values.length,
		Math.round(values.length * share),
	);
	const step = values.length / Math.max(1, extra);
	const added = Array.from(
		{ length: Math.max(0, extra) },
		(_, i) => values[Math.floor((i + 0.5) * step)]!,
	);
	return [...values, ...added].sort((a, b) => b - a);
};

// The market value expected at each slot of the draft of `year`, best first, for a pool of `size`
export const expectedValues = <P extends CollegePlayer>(
	view: CollegeView<P>,
	year: number,
	context: DraftContext<P>,
	size: number,
): number[] => {
	const coming = year === view.season;
	const entries = coming
		? comingClass(view, context)
		: laterClass(view, year, context);
	const mix = coming ? mixOf(view) : USUAL_MIX;
	const fromCollege = Math.round(size * (1 - SMALL_SCHOOL_SHARE));
	return withSmallSchools(slotValues(entries, fromCollege, mix), size);
};
