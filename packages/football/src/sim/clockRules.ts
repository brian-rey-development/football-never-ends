import { HURRY_UP_WINDOW_MINUTES } from "../generated/clockFit.ts";
import { strategyScale } from "./fourthDownRules.ts";
import {
	TWO_MINUTE_WARNING_TIME,
	LATE_MINUTES,
	bucketBy,
} from "./situation.ts";

export const BLOWOUT_POINTS = 24;

// The most points a team scores on one possession, a touchdown and the two point try, which is how the sim counts the scores a lead is worth, as in probOnside and the desperation tiers
export const POINTS_PER_POSSESSION = 8;

// A lead of more than two possessions, three scores. The NFL defense stops calling timeouts at it: in the last three minutes of the fourth quarter it calls one after 80% of the running snaps when the offense leads by 1 to 8, 72% at 9 to 16, 15% at 17 to 23 and 3% from 24, and kneeling offenses are decided on the same line, see kneelRules.ts. The data cannot place it more finely than 14 to 17, and the possession count says 17.
export const THREE_SCORE_LEAD = 2 * POINTS_PER_POSSESSION + 1;

const HURRY_UP_MIN_SCRIMMAGE = 50;

export const DESPERATION_MAX_SCRIMMAGE = 97;

// Trailing by more than ptsDownOver with at most this many minutes left (in a 15 minute quarter) means mostly throwing. A later tier that also matches wins.
export const DESPERATION_TIER_BOUNDS = [
	{ ptsDownOver: 0, minutes: 2 },
	{ ptsDownOver: 8, minutes: 3 },
	{ ptsDownOver: 16, minutes: 4 },
	{ ptsDownOver: 24, minutes: 6 },
] as const;

export type ClockSituation = {
	quarter: number;
	numPeriods: number;
	periodEndsWithKickoff: boolean;
	minutesLeft: number;
	quarterMinutes: number;
	scoreDiff: number;
	scrimmage: number;
};

// The offense that leads in the final period, short of a blowout, which stays in bounds to run the clock
export const isClockKeeper = (
	s: Pick<ClockSituation, "quarter" | "numPeriods" | "scoreDiff">,
) =>
	s.quarter === s.numPeriods && s.scoreDiff > 0 && s.scoreDiff < BLOWOUT_POINTS;

// Going out of bounds stops the NFL clock only late in a half, since it restarts when the ball is ready outside the last five minutes, so the draw that keeps the clock running after a run or a completion has one value for each of these phases. The edges are minutes left in a 15 minute quarter.
export const CLOCK_PHASE_EDGES = [
	LATE_MINUTES,
	TWO_MINUTE_WARNING_TIME,
] as const;
export const CLOCK_PHASES = CLOCK_PHASE_EDGES.length + 1;

export const clockPhase = (
	s: Pick<
		ClockSituation,
		"periodEndsWithKickoff" | "minutesLeft" | "quarterMinutes"
	>,
) => {
	if (!s.periodEndsWithKickoff) {
		return 0;
	}
	const scale = strategyScale(s.quarterMinutes);
	let phase = 0;
	for (const edge of CLOCK_PHASE_EDGES) {
		if (s.minutesLeft <= edge * scale) {
			phase += 1;
		}
	}
	return phase;
};

// Whether the team with the ball hurries when the clock is inside the window: both teams in the half once the ball is past midfield, and in the game the team that is behind or tied
export const hurryUpApplies = (
	s: Pick<
		ClockSituation,
		| "quarter"
		| "numPeriods"
		| "periodEndsWithKickoff"
		| "scoreDiff"
		| "scrimmage"
	>,
) => {
	if (s.quarter < s.numPeriods) {
		return s.periodEndsWithKickoff && s.scrimmage >= HURRY_UP_MIN_SCRIMMAGE;
	}
	return s.quarter === s.numPeriods && s.scoreDiff <= 0;
};

export const isHurryUp = (
	s: ClockSituation,
	windowMinutes: { half: number; game: number } = HURRY_UP_WINDOW_MINUTES,
) => {
	const minutes =
		s.quarter < s.numPeriods ? windowMinutes.half : windowMinutes.game;
	return (
		s.minutesLeft <= minutes * strategyScale(s.quarterMinutes) &&
		hurryUpApplies(s)
	);
};

// The deficits and the minutes left (in a 15 minute quarter, the edge belonging to the later bucket) by which the pace of an offense that trails in the final period is fitted, before the hurry-up window. The NFL team down two scores or more shortens its gap from the start of the quarter, to about 32 s from the tenth minute against the 41 s of the leader, and one down a score barely does until the window.
export const CHASE_DEFICIT_EDGES = [
	POINTS_PER_POSSESSION,
	2 * POINTS_PER_POSSESSION,
] as const;
export const CHASE_MINUTE_EDGES = [8, 6, 5, 4] as const;
export const CHASE_DEFICITS = CHASE_DEFICIT_EDGES.length + 1;
export const CHASE_BUCKETS = CHASE_MINUTE_EDGES.length + 1;

export type ChaseCell = { deficit: number; bucket: number };

export const chaseCell = (
	s: ClockSituation,
	windowMinutes: { half: number; game: number } = HURRY_UP_WINDOW_MINUTES,
): ChaseCell | undefined => {
	if (
		s.quarter !== s.numPeriods ||
		s.scoreDiff >= 0 ||
		isHurryUp(s, windowMinutes)
	) {
		return undefined;
	}
	const minutes = s.minutesLeft / strategyScale(s.quarterMinutes);
	return {
		deficit: bucketBy(-s.scoreDiff, CHASE_DEFICIT_EDGES),
		bucket: CHASE_MINUTE_EDGES.filter((edge) => minutes <= edge).length,
	};
};

// Seconds a play takes in the sim before the clock runs between plays: a run is the draw plus a second for every yardsPerSecond yards it gains, a dropback is the draw plus the same for the yards of a pass that is not intercepted
export const PLAY_SECONDS = {
	run: { min: 2, max: 4, yardsPerSecond: 10 },
	dropback: { min: 2, max: 6, yardsPerSecond: 20 },
} as const;

export type TimeoutRole = "offense" | "defense";

// Minutes left (in a 15 minute quarter) at which a timeout bucket ends, the edge itself belonging to the bucket it ends: one bucket for each minute from the sixth to the last, one for the sixth to eighth minute ((6, 8]) and one for more than eight, which the NFL rate of a timeout moves across minute by minute: it goes from 15% a snap in the sixth minute to 50% in the fourth. The edge belongs to the later bucket because the first snap after the two-minute warning is taken at exactly two minutes and is called a timeout after at the rate of the last two minutes (30% of the running ones in the second quarter against 3% in the minute before), not at that of the minute before it
export const TIMEOUT_BUCKET_EDGES = [8, 6, 5, 4, 3, 2, 1] as const;
export const TIMEOUT_BUCKETS = TIMEOUT_BUCKET_EDGES.length + 1;
export const TIMEOUT_MAX_LEFT = 3;

// What the clock was doing when a team could call a timeout after a snap. A kneel is a class of its own because the clock runs through it as through a run, yet in the second to last minute of a game the NFL defense calls a timeout after 4% of kneels and after 52% of the runs, so a table that pooled them gave a kneel the rate of a run.
const TIMEOUT_CLOCK_CLASSES = ["running", "stopped", "kneel"] as const;
export type TimeoutClockClass = (typeof TIMEOUT_CLOCK_CLASSES)[number];

export const timeoutClockClass = (play: {
	stopped: boolean;
	kneel: boolean;
}): TimeoutClockClass => {
	if (play.kneel) {
		return "kneel";
	}
	return play.stopped ? "stopped" : "running";
};

// The table is flat in this order, see timeoutIndex. clockFit.ts carries the shape it was generated with, so a layout change fails a test until the table is regenerated.
export const TIMEOUT_SHAPE = {
	roles: 2,
	periods: 3,
	clockClasses: TIMEOUT_CLOCK_CLASSES.length,
	margins: 4,
	buckets: TIMEOUT_BUCKETS,
	left: TIMEOUT_MAX_LEFT,
} as const;
export const TIMEOUT_CELLS = Object.values(TIMEOUT_SHAPE).reduce(
	(cells, size) => cells * size,
	1,
);

export type TimeoutCell = {
	role: 0 | 1;
	period: number;
	clockClass: number;
	margin: number;
	bucket: number;
	left: number;
};

// The period before the half, the final period (overtime included) and the periods that end without a stoppage
export type TimeoutSituation = Pick<
	ClockSituation,
	"quarter" | "numPeriods" | "minutesLeft" | "quarterMinutes" | "scoreDiff"
>;

// Overtime is counted with the final period but has no NFL data of its own: the log keeps regulation only, so its rates are those of the last quarter, and the sim fires a two-minute warning in overtime that the NFL log never has
const timeoutPeriod = (s: TimeoutSituation) => {
	if (s.quarter === s.numPeriods / 2) {
		return 0;
	}
	return s.quarter >= s.numPeriods ? 1 : 2;
};

const OTHER_PERIOD = 2;

// The first and third quarters, where a timeout saves no time that matters
export const isEarlyTimeoutPeriod = (s: TimeoutSituation) =>
	timeoutPeriod(s) === OTHER_PERIOD;

// Trailing, tied, leading, and out of reach (three scores) either way, from the side that would call the timeout. It is the line at which the NFL defense stops calling timeouts, not the blowout of isClockKeeper, because a defense down 17 to 23 calls them as seldom as one down 24 or more.
const timeoutMargin = (diff: number) => {
	if (Math.abs(diff) >= THREE_SCORE_LEAD) {
		return 3;
	}
	return diff < 0 ? 0 : diff === 0 ? 1 : 2;
};

const timeoutBucket = (minutes: number) => {
	let bucket = 0;
	for (const edge of TIMEOUT_BUCKET_EDGES) {
		if (minutes <= edge) {
			bucket += 1;
		}
	}
	return bucket;
};

export const timeoutCell = (
	s: TimeoutSituation,
	role: TimeoutRole,
	clockClass: TimeoutClockClass,
	left: number,
): TimeoutCell => {
	const period = timeoutPeriod(s);
	const minutes = s.minutesLeft / strategyScale(s.quarterMinutes);
	return {
		role: role === "offense" ? 0 : 1,
		period,
		clockClass: TIMEOUT_CLOCK_CLASSES.indexOf(clockClass),
		margin: timeoutMargin(role === "offense" ? s.scoreDiff : -s.scoreDiff),
		bucket: period === 2 ? 0 : timeoutBucket(minutes),
		left: Math.min(left, TIMEOUT_MAX_LEFT) - 1,
	};
};

const DIMENSIONS = [
	["role", "roles"],
	["period", "periods"],
	["clockClass", "clockClasses"],
	["margin", "margins"],
	["bucket", "buckets"],
	["left", "left"],
] as const;

// Index order is role, period, clockClass, margin, bucket, left
export const timeoutIndex = (c: TimeoutCell) =>
	DIMENSIONS.reduce((index, [field, size]) => {
		const value = c[field];
		if (!Number.isInteger(value) || value < 0 || value >= TIMEOUT_SHAPE[size]) {
			throw new RangeError(`${field} ${value} is outside the timeout table`);
		}
		return index * TIMEOUT_SHAPE[size] + value;
	}, 0);

export const desperationTier = (
	ptsDown: number,
	minutesLeft: number,
	quarterMinutes: number,
) => {
	const scale = strategyScale(quarterMinutes);
	return DESPERATION_TIER_BOUNDS.findLastIndex(
		({ ptsDownOver, minutes }) =>
			ptsDown > ptsDownOver && minutesLeft <= minutes * scale,
	);
};
