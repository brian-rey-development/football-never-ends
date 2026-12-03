import type {
	ClockClass,
	DriveCause,
	DriveStart,
	LogSnap,
	SnapKind,
} from "../types.ts";
import {
	find,
	isNullifiedByPenalty,
	scoredPoints,
	splitSnaps,
	type Event,
	type Snap,
} from "./calibrationPlays.ts";

type Previous = { kind: SnapKind | "kickoff"; turnedOverOnDowns: boolean };

type LogState = {
	left: [number, number];
	driveNumber: number;
	driveOffense: number | undefined;
	driveStart: DriveStart;
	previous: Previous | undefined;
};

const START_OF_GAME: DriveStart = {
	quarter: 1,
	minutesLeft: 15,
	cause: "kickoff",
};

const KICK_EVENTS = ["kickoff", "onsideKick"] as const;
const TRY_EVENTS = [
	"twoPointConversion",
	"extraPointAttempt",
	"extraPoint",
] as const;

const hasAny = <T extends Event["type"]>(
	events: readonly Event[],
	types: readonly T[],
) => types.some((type) => find(events, type));

// nflverse calls a scramble a run, and the sim logs one as a dropback followed by a run
const snapKind = (events: readonly Event[]): SnapKind | undefined => {
	if (find(events, "kneel")) {
		return "kneel";
	}
	if (find(events, "punt")) {
		return "punt";
	}
	if (find(events, "fieldGoalAttempt") || find(events, "fieldGoal")) {
		return "fieldGoal";
	}
	if (find(events, "dropback")) {
		return find(events, "run") ? "run" : "pass";
	}
	return find(events, "handoff") ? "run" : undefined;
};

const causeOf = (previous: Previous | undefined): DriveCause => {
	if (!previous || previous.kind === "kickoff") {
		return "kickoff";
	}
	if (previous.kind === "punt") {
		return "punt";
	}
	if (previous.kind === "fieldGoal") {
		return "other";
	}
	return previous.turnedOverOnDowns ? "downs" : "turnover";
};

const applyTimeouts = (
	state: LogState,
	events: readonly Event[],
	offense: number,
) => {
	const called = { offense: false, defense: false };
	for (const event of events) {
		if (event.type === "timeouts") {
			state.left = [event.timeouts[0], event.timeouts[1]];
		} else if (event.type === "timeout") {
			state.left[event.t] = event.numLeft;
			called[event.t === offense ? "offense" : "defense"] = true;
		}
	}
	return called;
};

const toLogSnap = (
	snap: Snap,
	kind: SnapKind,
	game: string,
	state: LogState,
	clockClass: ClockClass,
): LogSnap => {
	const { clock, events } = snap;
	return {
		game,
		quarter: clock.quarter,
		minutesLeft: clock.clock,
		scoreDiff: clock.scoreDiff,
		offenseLeft: state.left[clock.t],
		defenseLeft: state.left[clock.t === 0 ? 1 : 0],
		kind,
		clockClass,
		scored: scoredPoints(events),
		drive: `${game}|${state.driveNumber}`,
		driveStart: state.driveStart,
		offenseTimeout: false,
		defenseTimeout: false,
	};
};

const startDrive = (state: LogState, snap: Snap) => {
	state.driveNumber += 1;
	state.driveOffense = snap.clock.t;
	state.driveStart = {
		quarter: snap.clock.quarter,
		minutesLeft: snap.clock.clock,
		cause: causeOf(state.previous),
	};
};

const step = (
	state: LogState,
	snap: Snap,
	game: string,
	clockStopped: boolean,
): LogSnap | undefined => {
	const { events } = snap;
	if (hasAny(events, KICK_EVENTS)) {
		state.previous = { kind: "kickoff", turnedOverOnDowns: false };
		state.driveOffense = undefined;
		return undefined;
	}
	const kind = snapKind(events);
	if (hasAny(events, TRY_EVENTS) || !kind || isNullifiedByPenalty(events)) {
		return undefined;
	}
	if (state.driveOffense !== snap.clock.t) {
		startDrive(state, snap);
	}
	const logged = toLogSnap(
		snap,
		kind,
		game,
		state,
		clockStopped ? "stopped" : "running",
	);
	state.previous = {
		kind,
		turnedOverOnDowns: Boolean(find(events, "turnoverOnDowns")),
	};
	if (kind === "punt" || kind === "fieldGoal") {
		state.driveOffense = undefined;
	}
	return logged;
};

// A timeout event is logged after the play it follows and before the next clock event, so it belongs to the snap whose events hold it. One after a play a penalty nullified goes to the snap before, as nflverse has it.
export const extractLog = (
	events: readonly Event[],
	game: string,
	clockStops: readonly boolean[],
): LogSnap[] => {
	const state: LogState = {
		left: [3, 3],
		driveNumber: 0,
		driveOffense: undefined,
		driveStart: START_OF_GAME,
		previous: undefined,
	};
	const log: LogSnap[] = [];
	for (const [index, snap] of splitSnaps(events).entries()) {
		const logged = step(state, snap, game, clockStops[index] === true);
		const called = applyTimeouts(state, snap.events, snap.clock.t);
		const target = logged ?? log.at(-1);
		if (target) {
			target.offenseTimeout ||= called.offense;
			target.defenseTimeout ||= called.defense;
		}
		if (logged) {
			log.push(logged);
		}
	}
	return log;
};
