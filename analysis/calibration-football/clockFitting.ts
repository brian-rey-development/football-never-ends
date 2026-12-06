import { meanOr, sampleSd } from "@fne/kernel";
import {
	CHASE_BUCKETS,
	CHASE_DEFICITS,
	chaseCell,
	DESPERATION_MAX_SCRIMMAGE,
	isClockKeeper,
	CLOCK_PHASES,
	PLAY_SECONDS,
	clockPhase,
	desperationTier,
	hurryUpApplies,
	isHurryUp,
	type ClockSituation,
	TWO_MINUTE_WARNING_TIME,
} from "@fne/football/sim";
import type { ClockSnap } from "./clockSnaps.ts";
import { RUNNING_GAP_SECONDS } from "./snapLog.ts";
import {
	FIELD_LENGTH_YARDS,
	NFL_PERIODS,
	NFL_QUARTER_MINUTES,
} from "./constants.ts";
import { percentile, required } from "./stats.ts";

// The fewest snaps a cell can be fitted from. This is a convention and not a derived threshold: the mean of a gap has a standard deviation of about 30 s, so 30 snaps pin it down to about 5.5 s, a seventh of the 38 s steady gap, which is loose enough that a smaller cell is as likely to say nothing as something, and a shorter list of cells to drop would change no fit the real data makes.
export const MIN_CELL_SAMPLE = 30;
export const NO_MINIMUM = 0;
const SECONDS_PER_MINUTE = 60;
const FIT_MIN_MINUTES_LEFT = 0.4;
const STEADY_MIN_MINUTES_LEFT = 2;
const HURRY_FLOOR_MINUTES = 2;
const STEADY_FROM_MINUTES = 8;
const STEADY_MAX_MINUTES_LEFT = 13;
// A gap of a minute that starts above three minutes cannot be cut short by the two-minute warning, and a play clock gap is under a minute
const KEEPER_MIN_MINUTES_LEFT = 3;
// A cell that saw no snap go out of bounds counts half of one, so it still leaves a chance that a snap goes out, which a draw of 1 would forbid
const PSEUDO_OUT_OF_BOUNDS = 0.5;
const UNIFORM_HALF_WIDTH_SDS = Math.sqrt(3);

export type Sample = { label: string; min: number };

export const requireSample = (count: number, { label, min }: Sample) => {
	if (count < min) {
		throw new Error(
			`${label} has ${count} snaps, fewer than the ${min} a fit needs`,
		);
	}
};

const at = <T>(items: readonly T[], index: number, label: string): T =>
	required(items[index], `${label} for phase ${index}`);

export type Timing = {
	stayRunning: number;
	minSeconds: number;
	maxSeconds: number;
};
export type Pace = { minSeconds: number; maxSeconds: number };

const situationOf = (s: ClockSnap): ClockSituation => ({
	quarter: s.play.quarter,
	numPeriods: NFL_PERIODS,
	periodEndsWithKickoff: s.play.quarter % 2 === 0,
	minutesLeft: s.play.minutesLeft,
	quarterMinutes: NFL_QUARTER_MINUTES,
	scoreDiff: s.play.scoreDiff,
	scrimmage: FIELD_LENGTH_YARDS - s.play.yardsToGoal,
});

const isRegulation = (s: ClockSnap) => s.play.quarter <= NFL_PERIODS;

// Play.ts stops the clock itself on an incomplete pass, an interception, a penalty or a lost fumble, so no hurry-up or timeout draw applies to them and their gaps say nothing about the pace
const leavesClockRunning = (s: ClockSnap) =>
	s.play.kind !== "pass" || (s.play.complete && !s.play.interception);

const continuesDrive = (s: ClockSnap) => s.gapSeconds !== undefined;

const round3 = (value: number) => Number(value.toFixed(3));

// Play.ts stops the clock itself for touchdowns, turnovers, penalties and incomplete passes, so the draw covers the other snaps
const keepsRunning = (s: ClockSnap) =>
	!s.otherStop && !s.play.td && !s.play.interception;

const gapOf = (s: ClockSnap) => s.gapSeconds ?? 0;

const isTimedRunningSnap = (s: ClockSnap) =>
	keepsRunning(s) && continuesDrive(s) && !hadTimeout(s);

// A snap that goes out of bounds is followed by a gap nearly as long as any other early in a half, because the NFL clock restarts when the ball is ready, so what a snap costs is how much shorter its gap is than the gap of a snap that stays in bounds. That is the share of snaps that go out of bounds times the share of the gap they save, and the draw is what is left.
const runningShare = (
	group: readonly ClockSnap[],
	sample: Sample,
	outOfBoundsMin: number,
) => {
	const timed = group.filter(isTimedRunningSnap);
	const out = timed.filter((s) => s.outOfBounds);
	const inBounds = timed.filter((s) => !s.outOfBounds);
	requireSample(inBounds.length, sample);
	requireSample(out.length, {
		label: `${sample.label} out of bounds`,
		min: outOfBoundsMin,
	});
	if (out.length === 0) {
		return 1 - PSEUDO_OUT_OF_BOUNDS / (timed.length + PSEUDO_OUT_OF_BOUNDS);
	}
	const kept = Math.min(
		1,
		meanOr(out.map(gapOf), 0) / meanOr(inBounds.map(gapOf), 1),
	);
	return 1 - (out.length / timed.length) * (1 - kept);
};

export type HurryWindow = { half: number; game: number };

export type ClockRunning = {
	run: number[];
	completion: number[];
	sack: number[];
};

const phaseOf = (s: ClockSnap) => clockPhase(situationOf(s));

// A sack ends in bounds, so its share has no out of bounds snaps to need
const byPhase = (
	group: readonly ClockSnap[],
	label: string,
	min: number,
	outOfBoundsMin = min,
) =>
	Array.from({ length: CLOCK_PHASES }, (_, phase) =>
		round3(
			runningShare(
				group.filter((s) => phaseOf(s) === phase),
				{ label: `${label} in phase ${phase}`, min },
				outOfBoundsMin,
			),
		),
	);

export const fitClockRunning = (
	snaps: readonly ClockSnap[],
	minSample = MIN_CELL_SAMPLE,
): ClockRunning => {
	const regulation = snaps.filter(isRegulation);
	const kinds = (names: readonly string[]) =>
		regulation.filter((s) => names.includes(s.play.kind));
	return {
		run: byPhase(kinds(["run", "scramble"]), "runs", minSample),
		completion: byPhase(
			kinds(["pass"]).filter((s) => s.play.complete),
			"completions",
			minSample,
		),
		sack: byPhase(kinds(["sack", "aborted"]), "sacks", minSample, NO_MINIMUM),
	};
};

// A team that leads in the final period runs the clock down and stays in bounds on purpose, which the all-team draw averages away: in the last two minutes a leader's runs go out of bounds in under 1% of the NFL snaps and a trailing team's in about 12%. Only runs are fitted. A sack ends in bounds for everyone, and a leader completes too few passes late for a fit, only 5 of them have a gap to measure in the last two minutes of the three seasons, so a completion keeps the all-team draw.
export const fitClockKeeperRunning = (
	snaps: readonly ClockSnap[],
	minSample = MIN_CELL_SAMPLE,
): number[] => {
	const runs = snaps
		.filter(isRegulation)
		.filter((s) => isClockKeeper(situationOf(s)))
		.filter((s) => s.play.kind === "run" || s.play.kind === "scramble");
	return byPhase(runs, "clock keeper runs", minSample, NO_MINIMUM);
};

export const playDraw = (s: ClockSnap, draws: ClockRunning) => {
	const phase = phaseOf(s);
	if (s.play.kind === "sack" || s.play.kind === "aborted") {
		return at(draws.sack, phase, "sack draw");
	}
	return s.play.kind === "pass"
		? at(draws.completion, phase, "completion draw")
		: at(draws.run, phase, "run draw");
};

const meanOf = ({ min, max }: { min: number; max: number }) => (min + max) / 2;

// Mean play length in the sim, from PLAY_SECONDS: yards add to a run and to a pass that is not a sack
const playSeconds = (s: ClockSnap) => {
	const yards = Math.abs(s.play.yds);
	const { run, dropback } = PLAY_SECONDS;
	if (s.play.kind === "run" || s.play.kind === "scramble") {
		return meanOf(run) + yards / run.yardsPerSecond;
	}
	return s.play.kind === "pass"
		? meanOf(dropback) + yards / dropback.yardsPerSecond
		: meanOf(dropback);
};

const timedSnaps = (snaps: readonly ClockSnap[]) =>
	snaps.filter(
		(s) =>
			isRegulation(s) &&
			leavesClockRunning(s) &&
			keepsRunning(s) &&
			continuesDrive(s),
	);

const clockRunningBefore = (s: ClockSnap) =>
	s.offenseTimeout ||
	s.defenseTimeout ||
	(s.gapSeconds ?? 0) > RUNNING_GAP_SECONDS;

const hadTimeout = (s: ClockSnap) => s.offenseTimeout || s.defenseTimeout;

const REACH_QUANTILE = 0.99;
// A play clock gap is under a minute, which is all the reach there is when too few snaps are in the minute below the warning to measure it
const REACH_FALLBACK_MINUTES = 1;

// How far above the two-minute warning a snap can start and still have its gap cut short by it, which is the longest hurry-up gap, the 99th percentile of those in the minute below the warning, which it cannot cut
export const warningReachMinutes = (snaps: readonly ClockSnap[]) => {
	const gaps = timedSnaps(snaps)
		.filter(
			(s) =>
				s.play.minutesLeft > HURRY_FLOOR_MINUTES - 1 &&
				s.play.minutesLeft <= HURRY_FLOOR_MINUTES,
		)
		.map(gapOf);
	if (gaps.length < MIN_CELL_SAMPLE) {
		return REACH_FALLBACK_MINUTES;
	}
	return (
		required(percentile(gaps, REACH_QUANTILE), "gap quantile") /
		SECONDS_PER_MINUTE
	);
};

// The two-minute warning stops the clock for the next snap, so a gap that starts above it and ends at it is cut short by the rule and says nothing about the team's pace, and the sim cuts it the same way again. Which gaps it cut depends on how long they were, so leaving out the ones that ended at the warning would leave out the long ones and bias the mean down. A snap is left out by where it starts instead: only those that start at the warning or below it, or higher than any gap can reach, are kept.
const clearOfWarning = (reach: number) => (s: ClockSnap) =>
	s.play.minutesLeft <= TWO_MINUTE_WARNING_TIME ||
	s.play.minutesLeft > TWO_MINUTE_WARNING_TIME + reach;

// A gap that starts above the warning and ends at it was cut short by the rule, so all it says is that the team's gap was at least that long
const cutByWarning = (s: ClockSnap) =>
	s.play.minutesLeft > TWO_MINUTE_WARNING_TIME &&
	s.play.minutesLeft - gapOf(s) / SECONDS_PER_MINUTE <= TWO_MINUTE_WARNING_TIME;

type Gap = { seconds: number; cut: boolean };

// The mean of the gaps below horizon when some are cut short, which is the area under the Kaplan-Meier curve of the gaps, so that the gaps the warning cut count as at least as long as they were seen to be and not as exactly that long. Leaving them out would leave out the long gaps, and keeping them as they are would shorten the mean, either of which moves the mean of the minute that holds them.
export const censoredMean = (gaps: readonly Gap[], horizon: number) => {
	const times = [...new Set(gaps.map((g) => g.seconds))].sort((a, b) => a - b);
	let atRisk = gaps.length;
	let survival = 1;
	let previous = 0;
	let area = 0;
	for (const time of times.filter((t) => t < horizon)) {
		area += survival * (time - previous);
		const events = gaps.filter((g) => g.seconds === time && !g.cut).length;
		survival *= 1 - events / atRisk;
		atRisk -= gaps.filter((g) => g.seconds === time).length;
		previous = time;
	}
	return area + survival * (horizon - previous);
};

const betweenSeconds = (snaps: readonly ClockSnap[]) =>
	snaps
		.filter((s) => !hadTimeout(s))
		.map((s) => (s.gapSeconds ?? 0) - playSeconds(s));

// A uniform with the mean and standard deviation of the values. A gap cannot be below zero, so when the lower end clips the upper end is twice the mean, which keeps the mean the sim draws instead of shifting it up.
const uniformAround = (
	values: readonly number[],
	sample: Sample,
	scale = 1,
): Pace => {
	requireSample(values.length, sample);
	const centre = meanOr(values, 0) / scale;
	const half = UNIFORM_HALF_WIDTH_SDS * (sampleSd(values) ?? 0);
	if (centre - half < 0) {
		return { minSeconds: 0, maxSeconds: Math.max(0, Math.round(2 * centre)) };
	}
	return {
		minSeconds: Math.round(centre - half),
		maxSeconds: Math.round(centre + half),
	};
};

// stayRunning is the share of plays Play.ts leaves running that stay running, so the observed running share is divided by the draw Play.ts already made and the two do not multiply into a second stop
export const fitTiming = (
	snaps: readonly ClockSnap[],
	draws: ClockRunning,
	sample: Sample = { label: "timing", min: MIN_CELL_SAMPLE },
): Timing => {
	const observed = meanOr(
		snaps.map((s) => (clockRunningBefore(s) ? 1 : 0)),
		0,
	);
	const drawn = meanOr(
		snaps.map((s) => playDraw(s, draws)),
		1,
	);
	const running = snaps.filter((s) => clockRunningBefore(s));
	return {
		stayRunning: round3(Math.min(1, observed / drawn)),
		...uniformAround(betweenSeconds(running), sample),
	};
};

// A timeout called while the clock runs comes some seconds into the gap, so the seconds between the end of the play and the next snap are the lag, found the way the pace is, by taking the length of the play off the gap. Early in a game a timeout comes at the end of the play clock and saves nothing, and late in a half it comes about eight seconds in, so the lag has one value for each clock phase.
export const fitTimeoutLag = (
	snaps: readonly ClockSnap[],
	minSample = MIN_CELL_SAMPLE,
) => {
	const called = timedSnaps(snaps).filter(
		(s) => hadTimeout(s) && !s.outOfBounds,
	);
	return Array.from({ length: CLOCK_PHASES }, (_, phase) =>
		uniformAround(
			called
				.filter((s) => phaseOf(s) === phase)
				.map((s) => Math.max(0, gapOf(s) - playSeconds(s))),
			{
				label: `timeouts on a running clock in phase ${phase}`,
				min: minSample,
			},
		),
	);
};

export const hurrySnaps = (
	snaps: readonly ClockSnap[],
	windowMinutes: HurryWindow,
) => {
	const clear = clearOfWarning(warningReachMinutes(snaps));
	return timedSnaps(snaps).filter(
		(s) =>
			s.play.minutesLeft > FIT_MIN_MINUTES_LEFT &&
			clear(s) &&
			isHurryUp(situationOf(s), windowMinutes),
	);
};

// The hurry-up window is how many whole minutes before the end of a half, for every team, or of the game, for the trailing and tied teams, they keep a gap at most halfway between the gap they leave in the last two minutes and the steady gap of the rest of the final quarter. Snaps that go out of bounds are left out because their shorter gap belongs to the clock draw. NFL trailing teams keep the steady gap of about 36 s down to the sixth minute and about 20 s in the last two, so the fit starts the window where the gap crosses the midpoint.
export const fitHurryUpMinutes = (
	snaps: readonly ClockSnap[],
	quarter: number,
	minSample = MIN_CELL_SAMPLE,
) => {
	const horizon = warningReachMinutes(snaps) * SECONDS_PER_MINUTE;
	const behind = timedSnaps(snaps).filter(
		(s) =>
			s.play.quarter === quarter &&
			hurryUpApplies(situationOf(s)) &&
			!s.outOfBounds &&
			!hadTimeout(s),
	);
	const meanGap = (low: number, high: number) => {
		const gaps = behind.filter(
			(s) => s.play.minutesLeft > low && s.play.minutesLeft <= high,
		);
		requireSample(gaps.length, {
			label: `quarter ${quarter} gaps from ${low} to ${high} minutes left`,
			min: minSample,
		});
		return censoredMean(
			gaps.map((s) => ({ seconds: gapOf(s), cut: cutByWarning(s) })),
			horizon,
		);
	};
	const midpoint =
		(meanGap(STEADY_FROM_MINUTES, NFL_QUARTER_MINUTES) +
			meanGap(HURRY_FLOOR_MINUTES - 1, HURRY_FLOOR_MINUTES)) /
		2;
	let edge = HURRY_FLOOR_MINUTES;
	while (edge < STEADY_FROM_MINUTES && meanGap(edge, edge + 1) <= midpoint) {
		edge += 1;
	}
	return edge;
};

export const fitHurryUp = (
	snaps: readonly ClockSnap[],
	draws: ClockRunning,
	windowMinutes: HurryWindow,
	minSample = MIN_CELL_SAMPLE,
) => {
	const hurry = hurrySnaps(snaps, windowMinutes);
	return {
		run: fitTiming(
			hurry.filter((s) => s.play.kind === "run"),
			draws,
			{ label: "hurry-up runs", min: minSample },
		),
		dropback: fitTiming(
			hurry.filter((s) => s.play.kind !== "run"),
			draws,
			{ label: "hurry-up dropbacks", min: minSample },
		),
	};
};

const fitPace = (
	group: readonly ClockSnap[],
	sample: Sample,
	draws: ClockRunning,
) =>
	uniformAround(
		betweenSeconds(group),
		sample,
		meanOr(
			group.map((s) => playDraw(s, draws)),
			1,
		),
	);

const isRun = (s: ClockSnap) => s.play.kind === "run";

// Runs and dropbacks apart, because their draws differ
const paceByKind = (
	group: readonly ClockSnap[],
	name: string,
	draws: ClockRunning,
	min: number,
) => ({
	run: fitPace(group.filter(isRun), { label: `${name} runs`, min }, draws),
	dropback: fitPace(
		group.filter((s) => !isRun(s)),
		{ label: `${name} dropbacks`, min },
		draws,
	),
});

// The mean gap is what the sim reproduces, a gap of the steady pace only when Play.ts leaves the clock running, so the between time is the mean divided by that draw
export const fitSteadyPace = (
	snaps: readonly ClockSnap[],
	draws: ClockRunning,
	minSample = MIN_CELL_SAMPLE,
) => {
	const steady = timedSnaps(snaps).filter(
		(s) =>
			(s.play.quarter === 1 || s.play.quarter === 3) &&
			s.play.minutesLeft > STEADY_MIN_MINUTES_LEFT &&
			s.play.minutesLeft <= STEADY_MAX_MINUTES_LEFT,
	);
	return paceByKind(steady, "steady", draws, minSample);
};

// The offense that leads in the final period lets the play clock run down, so its run gaps run from 27 to 50 seconds and its dropback gaps from 21 to 52, where the steady pace of the first and third quarters has runs from 23 to 49. The window starts at the third minute so that the warning does not cut a gap short. A run is divided by the keeper draw of runs, the one the sim draws for it, and a dropback by the all-team draw.
export const fitClockKeeperPace = (
	snaps: readonly ClockSnap[],
	draws: ClockRunning,
	keeperRunning: readonly number[],
	minSample = MIN_CELL_SAMPLE,
) => {
	const keeping = timedSnaps(snaps).filter(
		(s) =>
			isClockKeeper(situationOf(s)) &&
			s.play.minutesLeft > KEEPER_MIN_MINUTES_LEFT &&
			s.play.minutesLeft <= STEADY_MAX_MINUTES_LEFT,
	);
	return paceByKind(
		keeping,
		"clock keeper",
		{ ...draws, run: [...keeperRunning] },
		minSample,
	);
};

// An offense that trails in the final period shortens its gap before the hurry-up window, by how far it trails and how little time is left, see CHASE_DEFICIT_EDGES in clockRules.ts. Runs and dropbacks are fitted together, because a team down two scores runs too seldom in a minute for a fit of its own, and the mean is divided by the all-team draw of the snaps in the cell like the steady pace.
export const fitChasePace = (
	snaps: readonly ClockSnap[],
	draws: ClockRunning,
	windowMinutes: HurryWindow,
	minSample = MIN_CELL_SAMPLE,
) => {
	const clear = clearOfWarning(warningReachMinutes(snaps));
	const chasing = timedSnaps(snaps).filter(clear);
	const cellOf = (s: ClockSnap) => chaseCell(situationOf(s), windowMinutes);
	const inCell = (deficit: number, bucket: number) =>
		chasing.filter((s) => {
			const cell = cellOf(s);
			return cell?.deficit === deficit && cell.bucket === bucket;
		});
	return Array.from({ length: CHASE_DEFICITS }, (_, deficit) =>
		Array.from({ length: CHASE_BUCKETS }, (_, bucket) =>
			fitPace(
				inCell(deficit, bucket),
				{ label: `chase deficit ${deficit} bucket ${bucket}`, min: minSample },
				draws,
			),
		),
	);
};

const dropbackShare = (snaps: readonly ClockSnap[]) =>
	round3(
		meanOr(
			snaps.map((s) => (s.play.kind === "run" ? 0 : 1)),
			0,
		),
	);

const isOpenField = (s: ClockSnap) =>
	FIELD_LENGTH_YARDS - s.play.yardsToGoal < DESPERATION_MAX_SCRIMMAGE;

const dropbackShareOf = (snaps: readonly ClockSnap[], sample: Sample) => {
	requireSample(snaps.length, { ...sample, min: Math.max(sample.min, 1) });
	return dropbackShare(snaps);
};

export const fitDesperation = (
	snaps: readonly ClockSnap[],
	tiers: number,
	minSample = MIN_CELL_SAMPLE,
) => {
	const open = snaps.filter(isOpenField);
	const finalPeriod = open.filter((s) => s.play.quarter === NFL_PERIODS);
	return {
		shares: Array.from({ length: tiers }, (_, tier) =>
			dropbackShareOf(
				finalPeriod.filter(
					(s) =>
						desperationTier(
							-s.play.scoreDiff,
							s.play.minutesLeft,
							NFL_QUARTER_MINUTES,
						) === tier,
				),
				{ label: `desperation tier ${tier}`, min: minSample },
			),
		),
		overtimeShare: dropbackShareOf(
			open.filter((s) => s.play.quarter > NFL_PERIODS && s.play.scoreDiff < 0),
			{ label: "trailing overtime snaps", min: minSample },
		),
	};
};
