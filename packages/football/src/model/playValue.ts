import { clamp } from "@fne/kernel";
import { expectedPoints, winProbability } from "./matchModel/index.ts";
import { nflSecondsLeft } from "./matchModel/nflSecondsLeft.ts";
import type { Down, SnapSituation } from "./matchModel/types.ts";
import type { TeamNum } from "../playByPlay.ts";

export type Pair<T> = [T, T];

export type GameInfo = {
	numPeriods: number;
	quarterLength: number;
	spread: number;
};

// The state at a snap, as the engine logs it before each play
export type ValueSnap = {
	t: TeamNum;
	down: number;
	toGo: number;
	scrimmage: number;
	quarter: number;
	clock: number;
	awaitingKickoff: TeamNum | undefined;
	awaitingAfterTouchdown: boolean;
};

// One snap and everything up to the next snap
export type ValueSegment = {
	snap: ValueSnap;
	scoreBefore: Pair<number>;
	points: Pair<number>;
	timeouts: Pair<number>;
	closed: boolean;
};

const SECONDS_PER_MINUTE = 60;
const TOUCHBACK_YARDS_TO_GOAL = 75;
const FIRST_AND_TEN: SnapSituation = {
	down: 1,
	toGo: 10,
	yardsToGoal: TOUCHBACK_YARDS_TO_GOAL,
};
const EXPECTED_CONVERSION_POINTS = 0.95;
const TOUCHDOWN_POINTS = 6;
const TOUCHDOWN_VALUE = 7;
const MIN_YARDS_TO_GOAL = 1;
const MAX_YARDS_TO_GOAL = 99;
const MAX_DOWN = 4;

const other = (t: TeamNum): TeamNum => (t === 0 ? 1 : 0);

const clampDown = (down: number): Down =>
	clamp(Math.round(down), 1, MAX_DOWN) as Down;

export const situationOf = ({ snap }: ValueSegment): SnapSituation => ({
	down: clampDown(snap.down),
	toGo: Math.max(1, snap.toGo),
	yardsToGoal: Math.min(
		MAX_YARDS_TO_GOAL,
		Math.max(MIN_YARDS_TO_GOAL, 100 - snap.scrimmage),
	),
});

type SnapState = {
	offense: TeamNum;
	situation: SnapSituation;
	bonus: Pair<number>;
};

// Kickoffs and conversions are valued as the receiving team's first and ten after a touchback, the usual NFL simplification
const snapState = (segment: ValueSegment): SnapState => {
	const { snap } = segment;
	if (snap.awaitingAfterTouchdown) {
		const bonus: Pair<number> = [0, 0];
		bonus[snap.t] = EXPECTED_CONVERSION_POINTS;
		return { offense: other(snap.t), situation: FIRST_AND_TEN, bonus };
	}
	if (snap.awaitingKickoff !== undefined) {
		return { offense: other(snap.t), situation: FIRST_AND_TEN, bonus: [0, 0] };
	}
	return { offense: snap.t, situation: situationOf(segment), bonus: [0, 0] };
};

const secondsLeft = (segment: ValueSegment, info: GameInfo) =>
	nflSecondsLeft({
		period: segment.snap.quarter,
		clockSeconds: segment.snap.clock * SECONDS_PER_MINUTE,
		numPeriods: info.numPeriods,
		quarterLengthMinutes: info.quarterLength,
	});

// Probability that teams[0] wins, from the situation at this snap
export const snapWinProbability = (segment: ValueSegment, info: GameInfo) => {
	const { offense, situation, bonus } = snapState(segment);
	const score = segment.scoreBefore;
	const diff = score[0] + bonus[0] - (score[1] + bonus[1]);
	const p = winProbability({
		scoreDiff: offense === 0 ? diff : -diff,
		secondsLeft: secondsLeft(segment, info),
		situation,
		timeoutsOffense: segment.timeouts[offense],
		timeoutsDefense: segment.timeouts[other(offense)],
		spread: offense === 0 ? info.spread : -info.spread,
	});
	return offense === 0 ? p : 1 - p;
};

const winnerShare = ([a, b]: Pair<number>) => (a === b ? 0.5 : a > b ? 1 : 0);

// A game still tied on points goes to the shootout winner, when there was one
export const finalWinProbability = (
	score: Pair<number>,
	shootout?: Pair<number>,
) =>
	score[0] === score[1] && shootout
		? winnerShare(shootout)
		: winnerShare(score);

export const snapExpectedPoints = (segment: ValueSegment) =>
	expectedPoints(situationOf(segment));

const pointsValue = (points: number) =>
	points >= TOUCHDOWN_POINTS ? TOUCHDOWN_VALUE : points;

// Points scored on the play, from the offense's side, or the expected points of the next snap when nobody scored
// nextEp lets a caller that already knows the next snap's expected points skip the lookup
export const valueAfter = (
	segment: ValueSegment,
	next: ValueSegment | undefined,
	nextEp?: number,
): number | undefined => {
	const t = segment.snap.t;
	const own = segment.points[t];
	const theirs = segment.points[other(t)];
	if (own > 0 || theirs > 0) {
		return pointsValue(own) - pointsValue(theirs);
	}
	if (!next) {
		return segment.closed ? 0 : undefined;
	}
	if (
		next.snap.awaitingKickoff !== undefined ||
		next.snap.awaitingAfterTouchdown
	) {
		return 0;
	}
	const ep = nextEp ?? snapExpectedPoints(next);
	return next.snap.t === t ? ep : -ep;
};
