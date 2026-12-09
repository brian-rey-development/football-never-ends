import { clamp, randIntWith } from "@fne/kernel";
import type { TeamNum } from "../../playByPlay.ts";
import {
	type ChaseCell,
	type ClockSituation,
	timeoutClockClass,
	clockPhase,
} from "../clockRules.ts";
import {
	ESTIMATED_SECONDS_PER_KNEEL_TIMEOUT,
	SECONDS_PER_MINUTE,
} from "../fourthDownRules.ts";
import {
	chaseSecondsBetweenPlays,
	timeoutLagSeconds,
	steadySecondsBetweenPlays,
	hurryUpSecondsBetweenPlays,
} from "../hurryUp.ts";
import { TWO_MINUTE_WARNING_TIME } from "../situation.ts";
import { chooseTimeout } from "../timeoutCall.ts";
import type { GameSimHost, RulesHost } from "./host.ts";
import { kickoffAfterEndOfPeriod } from "./periods.ts";

export type ClockHost = Pick<
	GameSimHost,
	| "clockState"
	| "clockSituation"
	| "currentPlay"
	| "field"
	| "settings"
	| "overtimeState"
	| "playByPlay"
	| "rng"
	| "team"
> &
	RulesHost<"doTimeout">;

export type TimeoutSnap = {
	offense: TeamNum;
	defense: TeamNum;
	situation: ClockSituation;
	points: number;
};

export type TimeoutPlay = {
	stopped: boolean;
	dt: number;
	kneel: boolean;
	runoff: number;
};

const FIELD_GOAL_TIME_SECONDS = 4;

export const clockSituation = (sim: ClockHost): ClockSituation => {
	const quarter = sim.team[0].stat.ptsQtrs.length;
	return {
		quarter,
		numPeriods: sim.settings.numPeriods,
		periodEndsWithKickoff: kickoffAfterEndOfPeriod(sim, quarter),
		minutesLeft: sim.clockState.clock,
		quarterMinutes: sim.settings.quarterLength,
		scoreDiff: sim.team[sim.field.o].stat.pts - sim.team[sim.field.d].stat.pts,
		scrimmage: sim.field.scrimmage,
	};
};

// The state the timeout rates are fitted on, which is the situation at the snap and not after the play
export const timeoutSnap = (
	sim: ClockHost,
	situation = sim.clockSituation(),
): TimeoutSnap => {
	return {
		offense: sim.field.o,
		defense: sim.field.d,
		situation,
		points: sim.team[0].stat.pts + sim.team[1].stat.pts,
	};
};

// Whether the play itself stopped the clock (an incompletion, a penalty, a turnover, going out of bounds, a score), before any timeout and before the two-minute warning, which stops it for every play alike and so says nothing about the play. It is the label the NFL log gives a snap, see stoppedByPlay in snapLog.ts. A kneel is running, because the NFL clock runs through it and the next snap follows at the play clock, even though Play.ts leaves isClockRunning false to let simPlay run the kneel's own time.
export const clockStoppedAfter = (sim: ClockHost, playType: string) => {
	return playType !== "kneel" && !sim.clockState.isClockRunning;
};

const canCallTimeout = (sim: ClockHost, snap: TimeoutSnap) => {
	const scored = sim.team[0].stat.pts + sim.team[1].stat.pts > snap.points;
	return (
		sim.clockState.clock > 0 &&
		!scored &&
		!sim.currentPlay.nullifiedByPenalty &&
		sim.overtimeState !== "over"
	);
};

// Returns the minutes the timeout adds to the time the play is credited with, which is what a kneel gives back, because its clock time was spent before the timeout and a team that calls one right after it stops the clock before the play clock runs, less the lag of a timeout called on a running clock
export const maybeCallTimeout = (
	sim: ClockHost,
	snap: TimeoutSnap,
	play: TimeoutPlay,
) => {
	const role = canCallTimeout(sim, snap) && chooseTimeoutRole(sim, snap, play);
	const adjustment = role ? timeoutAdjustment(sim, snap, play) : undefined;
	if (!role || adjustment === undefined) {
		return 0;
	}
	sim.clockState.clock += adjustment;
	sim.rules.doTimeout(snap[role], {
		offense: role === "offense",
		toStopClock: !play.stopped,
	});
	return adjustment;
};

const chooseTimeoutRole = (
	sim: ClockHost,
	snap: TimeoutSnap,
	play: TimeoutPlay,
) => {
	return chooseTimeout({
		situation: snap.situation,
		left: {
			offense: sim.clockState.timeouts[snap.offense],
			defense: sim.clockState.timeouts[snap.defense],
		},
		clockClass: timeoutClockClass(play),
		draw: sim.rng(),
		management: {
			offense: sim.team[snap.offense].scheme?.gameManagement,
			defense: sim.team[snap.defense].scheme?.gameManagement,
		},
	});
};

// Undefined when the lag is as long as the time left, because the clock would run out before the team could call it. The fitted rate counts only the timeouts that were called in time, so one drawn in the gap that runs into the two-minute warning is called just before it, and the lag is cut to the time left, and is not refused.
export const timeoutAdjustment = (
	sim: ClockHost,
	snap: TimeoutSnap,
	play: TimeoutPlay,
) => {
	const refund = play.kneel
		? Math.max(
				0,
				play.dt - ESTIMATED_SECONDS_PER_KNEEL_TIMEOUT / SECONDS_PER_MINUTE,
			)
		: 0;
	const lag = Math.min(
		timeoutLag(sim, snap, play),
		minutesBeforeWarning(sim, snap.situation.quarter),
	);
	if (lag >= sim.clockState.clock) {
		return undefined;
	}
	return refund - lag;
};

const minutesBeforeWarning = (sim: ClockHost, quarter: number) => {
	if (
		!kickoffAfterEndOfPeriod(sim, quarter) ||
		sim.clockState.twoMinuteWarningHappened
	) {
		return Infinity;
	}
	return Math.max(0, sim.clockState.clock - TWO_MINUTE_WARNING_TIME);
};

// A team that calls a timeout while the clock runs does it some seconds into the gap, not at once, so that part of the runoff is spent. The lag is fitted by the clock at the snap, like the runoff, and in game seconds.
export const timeoutLag = (
	sim: ClockHost,
	snap: TimeoutSnap,
	play: { stopped: boolean; kneel: boolean; runoff: number },
) => {
	if (play.stopped || play.kneel) {
		return 0;
	}
	const seconds = timeoutLagSeconds(clockPhase(snap.situation), sim.rng);
	return Math.min(
		seconds / SECONDS_PER_MINUTE / sim.settings.pace,
		play.runoff,
	);
};

const crossesWarning = (sim: ClockHost, quarter: number, runoff: number) => {
	return (
		kickoffAfterEndOfPeriod(sim, quarter) &&
		!sim.clockState.twoMinuteWarningHappened &&
		sim.clockState.clock - runoff <= TWO_MINUTE_WARNING_TIME
	);
};

// Minutes the clock runs between the end of a play and the next snap, which can be more than 40 seconds because there is time before the play clock starts. Nothing is changed here, a timeout can still stop the clock before it runs.
export const drawRunoff = (
	sim: ClockHost,
	playType: string,
	hurry: boolean,
	keeper: boolean,
	chase?: ChaseCell,
) => {
	if (!sim.clockState.isClockRunning) {
		return 0;
	}
	const isRun = playType === "run";
	const runoff = hurry
		? hurryUpRunoff(sim, isRun)
		: paceSeconds(sim, isRun, keeper, chase) / SECONDS_PER_MINUTE;
	return runoff / sim.settings.pace;
};

const paceSeconds = (
	sim: ClockHost,
	isRun: boolean,
	keeper: boolean,
	chase: ChaseCell | undefined,
) =>
	chase
		? chaseSecondsBetweenPlays(chase, sim.rng)
		: steadySecondsBetweenPlays(isRun, keeper, sim.rng);

export const clockRunoffAfterPlay = (
	sim: ClockHost,
	quarter: number,
	drawn: number,
) => {
	let runoff = sim.clockState.isClockRunning ? drawn : 0;
	if (crossesWarning(sim, quarter, runoff)) {
		sim.clockState.twoMinuteWarningHappened = true;
		sim.clockState.isClockRunning = false;
		sim.playByPlay.logEvent({
			type: "twoMinuteWarning",
			clock: TWO_MINUTE_WARNING_TIME,
		});
		runoff = clamp(sim.clockState.clock - TWO_MINUTE_WARNING_TIME, 0, Infinity);
	}
	return Math.min(runoff, sim.clockState.clock);
};

const hurryUpRunoff = (sim: ClockHost, isRun: boolean) => {
	const runoff = hurryUpSecondsBetweenPlays(isRun, sim.rng) / 60;
	// Leave some time for a FG attempt!
	return sim.clockState.clock - runoff < 0
		? randIntWith(sim.rng, 0, FIELD_GOAL_TIME_SECONDS) / 60
		: runoff;
};

export const checkTwoMinuteWarning = (sim: ClockHost, quarter: number) => {
	if (
		!kickoffAfterEndOfPeriod(sim, quarter) ||
		sim.clockState.clock > TWO_MINUTE_WARNING_TIME ||
		sim.clockState.twoMinuteWarningHappened
	) {
		return;
	}
	sim.clockState.twoMinuteWarningHappened = true;
	sim.clockState.isClockRunning = false;
	sim.playByPlay.logEvent({
		type: "twoMinuteWarning",
		clock: sim.clockState.clock,
	});
};

export const doTimeout = (
	sim: ClockHost,
	t: TeamNum,
	{ offense, toStopClock }: { offense: boolean; toStopClock: boolean },
) => {
	if (sim.clockState.timeouts[t] <= 0) {
		return;
	}

	sim.clockState.timeouts[t] -= 1;
	logTimeouts(sim);
	sim.clockState.isClockRunning = false;
	sim.playByPlay.logEvent({
		type: "timeout",
		clock: sim.clockState.clock,
		offense,
		numLeft: sim.clockState.timeouts[t],
		t,
		toStopClock,
	});
};

export const logTimeouts = (sim: ClockHost) => {
	sim.playByPlay.logEvent({
		type: "timeouts",
		timeouts: [...sim.clockState.timeouts],
	});
};
