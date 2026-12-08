import {
	DOWN_COUNT,
	STRATEGY_REFERENCE_MINUTES,
	TWO_MINUTE_WARNING_TIME,
} from "./situation.ts";

export const ESTIMATED_SECONDS_PER_KNEEL = 42;
export const ESTIMATED_SECONDS_PER_KNEEL_TIMEOUT = 2;

export const SECONDS_PER_MINUTE = 60;
// No coach tries a kick the kicker misses most of the time, whatever the league average kicker does from there
export const MIN_ATTEMPT_MAKE_PROB = 0.3;
const NEED_TOUCHDOWN_MINUTES = 2;
const NEED_TOUCHDOWN_DEFICIT = 3;
const LATE_KICK_MINUTES = 6;
const LATE_KICK_MIN_MAKE_PROB = 0.5;
const END_OF_PERIOD_KICK_SECONDS = 10;
const END_OF_PERIOD_KICK_MIN_MAKE_PROB = 0.02;
const OVERTIME_WIN_MIN_MAKE_PROB = 0.9;
const OVERTIME_TIED_MIN_MAKE_PROB = 0.7;
const MIN_KNEEL_RECOVERY_MINUTES = 0.5;
const LATE_KICK_MAX_TRAILING = 2;
const LATE_KICK_MIN_LEAD = 4;
const LATE_KICK_MAX_LEAD = 8;

// Mean make probability of a league-average sim kicker by yards to goal, read off probMadeFieldGoal, to decide whether a kick is makeable when only the field position is known. fourthDownRules parity tests keep it within 0.04 of the real thing.
const AVERAGE_KICKER_MAKE_POINTS: readonly (readonly [number, number])[] = [
	[1, 0.957],
	[10, 0.957],
	[15, 0.927],
	[20, 0.887],
	[25, 0.787],
	[30, 0.687],
	[35, 0.527],
	[40, 0.327],
	[44, 0.077],
	[46, 0],
];

export const averageKickerMakeProbability = (yardsToGoal: number) => {
	const points = AVERAGE_KICKER_MAKE_POINTS;
	const index = points.findIndex(([yards]) => yards >= yardsToGoal);
	if (index === -1) {
		return 0;
	}
	if (index === 0) {
		return points[0]?.[1] ?? 0;
	}
	const [y0, p0] = points[index - 1] ?? [0, 0];
	const [y1, p1] = points[index] ?? [0, 0];
	return p0 + ((p1 - p0) * (yardsToGoal - y0)) / (y1 - y0);
};

export type OvertimeState =
	| undefined
	| "initialKickoff"
	| "firstPossession"
	| "secondPossession"
	| "bothTeamsPossessed"
	| "over";

export type RuleState = {
	down: number;
	quarter: number;
	numPeriods: number;
	minutesLeft: number;
	quarterMinutes: number;
	scoreDiff: number;
	probMakeFieldGoal: number;
	periodEndsWithKickoff: boolean;
	suddenDeath: boolean;
	overtimeState: OvertimeState;
	timeouts: number;
};

export type ForcedPlay = "fieldGoalLate" | "fieldGoal" | "go";

export const strategyScale = (quarterMinutes: number) =>
	quarterMinutes / STRATEGY_REFERENCE_MINUTES;

export const needsTouchdown = (s: RuleState) =>
	s.quarter >= s.numPeriods &&
	s.scoreDiff < -NEED_TOUCHDOWN_DEFICIT &&
	(s.minutesLeft <= NEED_TOUCHDOWN_MINUTES * strategyScale(s.quarterMinutes) ||
		s.overtimeState === "secondPossession");

const overtimeFieldGoalWins = (s: RuleState) =>
	s.quarter > s.numPeriods &&
	(s.suddenDeath ||
		s.overtimeState === "secondPossession" ||
		s.overtimeState === "bothTeamsPossessed") &&
	s.scoreDiff > -3 &&
	s.probMakeFieldGoal >= OVERTIME_WIN_MIN_MAKE_PROB;

const lateKickTakesLeadOrScores = (s: RuleState) => {
	const trailingByLittle =
		s.scoreDiff <= 0 && s.scoreDiff >= -LATE_KICK_MAX_TRAILING;
	const leadingByAlmostTwoScores =
		s.scoreDiff >= LATE_KICK_MIN_LEAD && s.scoreDiff <= LATE_KICK_MAX_LEAD;
	return (
		s.probMakeFieldGoal >= LATE_KICK_MIN_MAKE_PROB &&
		s.quarter === s.numPeriods &&
		s.minutesLeft <= LATE_KICK_MINUTES * strategyScale(s.quarterMinutes) &&
		(trailingByLittle || leadingByAlmostTwoScores)
	);
};

const overtimeTiedKick = (s: RuleState) =>
	s.quarter > s.numPeriods &&
	(s.suddenDeath || s.overtimeState !== "firstPossession") &&
	s.scoreDiff === 0 &&
	s.probMakeFieldGoal >= OVERTIME_TIED_MIN_MAKE_PROB;

// The plays getPlayType decides by rule before the fourth-down table is consulted, in the order it consults them. A field goal at the end of a period applies on any down, the rest only on fourth down.
export const forcedPlay = (s: RuleState): ForcedPlay | undefined => {
	const mustScoreTouchdown = needsTouchdown(s);
	if (
		s.minutesLeft <= END_OF_PERIOD_KICK_SECONDS / SECONDS_PER_MINUTE &&
		s.periodEndsWithKickoff &&
		!mustScoreTouchdown &&
		s.probMakeFieldGoal >= END_OF_PERIOD_KICK_MIN_MAKE_PROB
	) {
		return "fieldGoalLate";
	}
	if (overtimeFieldGoalWins(s)) {
		return "fieldGoal";
	}
	if (s.down !== DOWN_COUNT) {
		return undefined;
	}
	if (mustScoreTouchdown) {
		return "go";
	}
	return lateKickTakesLeadOrScores(s) || overtimeTiedKick(s)
		? "fieldGoal"
		: undefined;
};

export const timeRemainingAfterKneels = ({
	minutesLeft,
	nextDown,
	lastDown,
	numTimeouts,
}: {
	minutesLeft: number;
	nextDown: number;
	lastDown: number;
	numTimeouts: number;
}) => {
	let clockStopsRemaining =
		numTimeouts + (minutesLeft > TWO_MINUTE_WARNING_TIME ? 1 : 0);
	let timeRemaining = minutesLeft;
	const output = [];
	for (let down = nextDown; down <= lastDown; down += 1) {
		const stopsClock = down < DOWN_COUNT && clockStopsRemaining > 0;
		if (stopsClock) {
			clockStopsRemaining -= 1;
		}
		const seconds =
			down < DOWN_COUNT && !stopsClock
				? ESTIMATED_SECONDS_PER_KNEEL
				: ESTIMATED_SECONDS_PER_KNEEL_TIMEOUT;
		timeRemaining -= seconds / SECONDS_PER_MINUTE;
		output.push(timeRemaining);
	}
	return output;
};

// A trailing team does not punt when the opponent could kneel the clock down from here, or at all in overtime
export const shouldNeverPunt = (s: RuleState) => {
	if (s.scoreDiff >= 0) {
		return false;
	}
	if (s.quarter > s.numPeriods) {
		return true;
	}
	if (s.quarter !== s.numPeriods) {
		return false;
	}
	const afterKneels = timeRemainingAfterKneels({
		minutesLeft: s.minutesLeft,
		nextDown: 1,
		lastDown: DOWN_COUNT - 1,
		numTimeouts: s.timeouts,
	});
	return (afterKneels.at(-1) ?? Infinity) < MIN_KNEEL_RECOVERY_MINUTES;
};
