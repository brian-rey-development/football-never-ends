import { clamp, logistic } from "@fne/kernel";

const DISTANCE_EDGES = [2, 4, 7, 10] as const;
const BLOWOUT_MARGIN = 9;
// Trailing or leading by a whole number of points up to each edge, then one more bucket past the last
const SCORE_EDGES = [-BLOWOUT_MARGIN, -1, 0, BLOWOUT_MARGIN - 1] as const;
// Yards to the opponent's goal line, so the first buckets are the goal line and red zone and the last is backed up deep in the offense's own end
const FIELD_EDGES = [2, 5, 10, 20, 89] as const;
export const DOWN_COUNT = 4;
export const DISTANCE_BUCKETS = DISTANCE_EDGES.length + 1;
export const SCORE_BUCKETS = SCORE_EDGES.length + 1;
export const FIELD_BUCKETS = FIELD_EDGES.length + 1;
export const PHASE_COUNT = 7;

export const PHASE_EARLY = 0;
export const PHASE_LATE_GAME_OPEN = 1;
export const PHASE_FINAL_MINUTES = 2;
export const PHASE_LATE_MIDDLE = 3;
export const PHASE_LATE_END = 4;
// The last two minutes of the first half are two phases of their own, the second before the half and the last before it, because the NFL throws on 56% of the snaps before them, 69% from the second to the first minute and 83% in the last one, and the first and third quarters on 54%. A table that put them in the early phase gave the first and third quarters the passes of the two minute drill.
export const PHASE_HALF_END_FIRST = 5;
export const PHASE_HALF_END_LAST = 6;
// The fourth-down table keeps three phases, so the last five minutes are one phase for it and the choice on fourth down does not follow the minute as the NFL's does: a trailing team punts on 25% of its fourth downs from the fifth to the third minute, 10% in the third and 4% in the last two, and the sim on 36%, 35% and 2%. This is a known limitation. A fourth-down choice in the last three minutes is too rare for a cell (9 to 80 decisions in the three seasons) to pass the minimum sample of the other fits, and a table fitted to those cells moved the fourth-down rows inside the opponent's 40 away from the NFL.
export const FOURTH_DOWN_PHASE_COUNT = PHASE_FINAL_MINUTES + 1;
// The choice to go for it has a phase of its own for each of the two minutes of the end of the first half, 850 decisions in the three seasons (431 and 419 by half), because that held out better than folding them into the early phase, by 12.8 in the log-likelihood of the seasons not fitted (go -2652.7 against -2665.5, choose-fourth-down-phases.ts). The choice between a field goal and a punt keeps the folded phases, which hold out at -370.4 against -369.2 for the two phases of the half and -361.8 for those and the last five minutes of the game split in three, a gain left for later.
const GO_HALF_END_FIRST = 3;
const GO_HALF_END_LAST = 4;
export const FOURTH_DOWN_GO_PHASE_COUNT = GO_HALF_END_LAST + 1;
export type TimePhase =
	| typeof PHASE_EARLY
	| typeof PHASE_LATE_GAME_OPEN
	| typeof PHASE_FINAL_MINUTES
	| typeof PHASE_LATE_MIDDLE
	| typeof PHASE_LATE_END
	| typeof PHASE_HALF_END_FIRST
	| typeof PHASE_HALF_END_LAST;

// Clock lengths in the strategy rules were written for 15 minute quarters and scale with the quarter length. Real rules and clock arithmetic (the two-minute warning, kneels, the end of period kick) stay absolute.
export const STRATEGY_REFERENCE_MINUTES = 15;
export const TWO_MINUTE_WARNING_TIME = 2;

export const LATE_PHASE_SHARE = 1 / 3;

// The edges of the late phases in minutes of a 15 minute quarter, which the clock phases of clockRules.ts and the fits derive from too. The two phases that split the final-minutes phase start at these shares of the late window. The NFL pass rate moves by the minute across them: a leader passes on 30% of the snaps from the fifth to the third minute, 24% in the third and 16% in the last two.
export const LATE_MINUTES = STRATEGY_REFERENCE_MINUTES * LATE_PHASE_SHARE;
const LATE_MIDDLE_MINUTES = 3;
const LATE_MIDDLE_START_SHARE = LATE_MIDDLE_MINUTES / LATE_MINUTES;
// The last phase is the time of the NFL's two-minute warning on purpose, the pass rate and the clock draws change there
const LATE_END_START_SHARE = TWO_MINUTE_WARNING_TIME / LATE_MINUTES;
const HALF_END_LAST_MINUTES = 1;
const HALF_END_LAST_START_SHARE = HALF_END_LAST_MINUTES / LATE_MINUTES;

const MAX_LOG_ODDS_PROB = 0.999;

export type GameSituation = {
	down: number;
	toGo: number;
	yardsToGoal: number;
	scoreDiff: number;
	phase: TimePhase;
};

export const bucketBy = (value: number, edges: readonly number[]) => {
	const index = edges.findIndex((edge) => value <= edge);
	return index === -1 ? edges.length : index;
};

export const bucketDistance = (toGo: number) => bucketBy(toGo, DISTANCE_EDGES);

export const bucketScore = (scoreDiff: number) =>
	bucketBy(scoreDiff, SCORE_EDGES);

export const bucketField = (yardsToGoal: number) =>
	bucketBy(yardsToGoal, FIELD_EDGES);

export type FourthDownPhase =
	| typeof PHASE_EARLY
	| typeof PHASE_LATE_GAME_OPEN
	| typeof PHASE_FINAL_MINUTES;

export const fourthDownPhase = (phase: TimePhase): FourthDownPhase => {
	if (phase === PHASE_HALF_END_FIRST || phase === PHASE_HALF_END_LAST) {
		return PHASE_EARLY;
	}
	return phase === PHASE_EARLY || phase === PHASE_LATE_GAME_OPEN
		? phase
		: PHASE_FINAL_MINUTES;
};

export type FourthDownGoPhase =
	| FourthDownPhase
	| typeof GO_HALF_END_FIRST
	| typeof GO_HALF_END_LAST;

export const fourthDownGoPhase = (phase: TimePhase): FourthDownGoPhase => {
	if (phase === PHASE_HALF_END_FIRST) {
		return GO_HALF_END_FIRST;
	}
	return phase === PHASE_HALF_END_LAST
		? GO_HALF_END_LAST
		: fourthDownPhase(phase);
};

const halfEndPhase = (minutesLeft: number, lateMinutes: number) => {
	if (minutesLeft > lateMinutes * LATE_END_START_SHARE) {
		return PHASE_EARLY;
	}
	return minutesLeft > lateMinutes * HALF_END_LAST_START_SHARE
		? PHASE_HALF_END_FIRST
		: PHASE_HALF_END_LAST;
};

const lateGamePhase = (minutesLeft: number, lateMinutes: number) => {
	if (minutesLeft > lateMinutes) {
		return PHASE_LATE_GAME_OPEN;
	}
	if (minutesLeft > lateMinutes * LATE_MIDDLE_START_SHARE) {
		return PHASE_FINAL_MINUTES;
	}
	return minutesLeft > lateMinutes * LATE_END_START_SHARE
		? PHASE_LATE_MIDDLE
		: PHASE_LATE_END;
};

export const getTimePhase = ({
	quarter,
	numPeriods,
	minutesLeft,
	lateMinutes,
}: {
	quarter: number;
	numPeriods: number;
	minutesLeft: number;
	lateMinutes: number;
}): TimePhase => {
	if (quarter < numPeriods) {
		return quarter === numPeriods / 2
			? halfEndPhase(minutesLeft, lateMinutes)
			: PHASE_EARLY;
	}
	return lateGamePhase(minutesLeft, lateMinutes);
};

export const boundedLogit = (p: number) => {
	const bounded = clamp(p, 1 - MAX_LOG_ODDS_PROB, MAX_LOG_ODDS_PROB);
	return Math.log(bounded / (1 - bounded));
};

export const shiftLogOdds = (p: number, shift: number) =>
	logistic(boundedLogit(p) + shift);
