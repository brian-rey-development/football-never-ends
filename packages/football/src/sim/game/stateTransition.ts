import {
	CLOCK_KEEPER_RUNNING_AFTER,
	CLOCK_RUNNING_AFTER,
} from "../../generated/clockFit.ts";
import type { Rng } from "@fne/kernel";
import {
	SCRIMMAGE_KICKOFF,
	SCRIMMAGE_KICKOFF_SAFETY,
	SCRIMMAGE_TOUCHBACK,
} from "./constants.ts";
import {
	getPenaltyInfo,
	getPts,
	type PlayEvent,
	type PlayEventOf,
	type PlayType,
} from "./playEvents.ts";
import type { State } from "./PlayState.ts";
import type { GameSimSettings } from "./settings.ts";
import type { TeamNum } from "../../playByPlay.ts";

// What the transitions read from the play: the stream, the kickoff touchback spot, and the offense and clock phase at the snap
export type Snap = {
	readonly host: {
		readonly rng: Rng;
		readonly settings: Pick<GameSimSettings, "scrimmageTouchbackKickoff">;
	};
	readonly state: { readonly initial: Pick<State, "o"> };
	readonly clockPhaseAtSnap: number;
	readonly clockKeeperAtSnap: boolean;
};

export type EventOutcome = { safety: boolean; td: boolean; touchback: boolean };

type Transition<T extends PlayType> = (
	event: PlayEventOf<T>,
	state: State,
	snap: Snap,
) => void;

type Transitions = { [T in PlayType]?: Transition<T> };

const ONE_YARD_LINE = 99;
const FUMBLE_OUT_OF_BOUNDS = 0.05;

const TOUCHDOWN_IS_POSSIBLE = new Set<PlayType>([
	"kr",
	"onsideKickRecovery",
	"pr",
	"rus",
	"pssCmp",
	"int",
	"fmbRec",
]);

const SAFETY_IS_POSSIBLE = new Set<PlayType>(["rus", "pssCmp", "sk"]);

const keepsClockRunning = (snap: Snap, draws: readonly number[]) => {
	const draw = draws[snap.clockPhaseAtSnap];
	if (draw === undefined) {
		throw new RangeError(`No clock draw for phase ${snap.clockPhaseAtSnap}`);
	}
	return snap.host.rng() < draw;
};

const enforcePenalty: Transition<"penalty"> = (event, state) => {
	if (event.spotYds !== undefined && !event.tackOn) {
		state.scrimmage += event.spotYds;
	}
	const { halfDistanceToGoal, penYdsSigned, placeOnOne } = getPenaltyInfo(
		state,
		event,
	);
	if (placeOnOne) {
		state.scrimmage = ONE_YARD_LINE;
	} else if (halfDistanceToGoal) {
		state.scrimmage = Math.round(state.scrimmage / 2);
	} else {
		state.scrimmage += penYdsSigned;
	}
	if (event.automaticFirstDown || state.numPossessionChanges > 0) {
		state.newFirstDown();
	}
	state.isClockRunning = false;
};

const changePossession: Transition<"possessionChange"> = (event, state) => {
	state.scrimmage += event.yds;
	state.possessionChange();
	if (event.subtype === "missedFg" && state.scrimmage < SCRIMMAGE_TOUCHBACK) {
		state.scrimmage = SCRIMMAGE_TOUCHBACK;
	}
	if (event.subtype === "kickoff") {
		state.awaitingKickoff = undefined;
		state.awaitingAfterSafety = false;
		if (state.overtimeState === "initialKickoff") {
			state.overtimeState = "firstPossession";
		}
	}
	if (event.subtype !== "turnover") {
		state.currentDrive = undefined;
	}
};

const kick = (event: PlayEventOf<"fg" | "xp">, state: State, snap: Snap) => {
	if (event.type === "xp" || event.made) {
		state.awaitingKickoff = snap.state.initial.o;
		state.scrimmage = SCRIMMAGE_KICKOFF;
	}
	if (event.type === "xp" && !event.made) {
		state.missedXP = state.o;
	}
	if (event.type === "fg" && event.made && event.late) {
		state.madeLateFG = state.o;
	}
	state.awaitingAfterTouchdown = false;
	state.isClockRunning = false;
};

// Possession may have changed during the attempt, so the scoring team goes back on offense
const finishConversion: Transition<"twoPointConversionDone"> = (
	event,
	state,
) => {
	state.o = event.t;
	state.d = state.o === 0 ? 1 : 0;
	state.twoPointConversionTeam = undefined;
	state.awaitingKickoff = event.t;
	state.scrimmage = SCRIMMAGE_KICKOFF;
	state.awaitingAfterTouchdown = false;
	state.isClockRunning = false;
};

const recoverFumble: Transition<"fmbRec"> = (event, state, snap) => {
	state.scrimmage += event.yds;
	state.isClockRunning = event.lost
		? false
		: snap.host.rng() > FUMBLE_OUT_OF_BOUNDS;
};

const advance = (state: State, yds: number) => {
	state.scrimmage += yds;
};

const KICKING_TRANSITIONS: Transitions = {
	k: (event, state) => {
		state.scrimmage = 100 - event.kickTo;
	},
	onsideKick: (event, state) => {
		state.scrimmage = 100 - event.kickTo;
	},
	touchbackKick: (_event, state, snap) => {
		state.scrimmage = snap.host.settings.scrimmageTouchbackKickoff;
	},
	kr: (event, state) => advance(state, event.yds),
	onsideKickRecovery: (event, state) => {
		state.scrimmage += event.yds;
		state.awaitingKickoff = undefined;
		state.awaitingAfterSafety = false;
		state.newFirstDown();
	},
	p: (event, state) => advance(state, event.yds),
	touchbackPunt: (_event, state) => {
		state.scrimmage = SCRIMMAGE_TOUCHBACK;
	},
	pr: (event, state) => advance(state, event.yds),
	fg: kick,
	xp: kick,
};

const SCRIMMAGE_TRANSITIONS: Transitions = {
	rus: (event, state, snap) => {
		state.incrementDown();
		state.scrimmage += event.yds;
		state.isClockRunning =
			!event.outOfBounds &&
			keepsClockRunning(
				snap,
				snap.clockKeeperAtSnap
					? CLOCK_KEEPER_RUNNING_AFTER
					: CLOCK_RUNNING_AFTER.run,
			);
	},
	// The clock of a kneel runs in GameSim's own time step
	kneel: (event, state) => {
		state.incrementDown();
		state.scrimmage += event.yds;
		state.isClockRunning = false;
	},
	sk: (event, state, snap) => {
		state.scrimmage += event.yds;
		state.isClockRunning = keepsClockRunning(snap, CLOCK_RUNNING_AFTER.sack);
	},
	dropback: (_event, state) => state.incrementDown(),
	pssCmp: (event, state, snap) => {
		state.scrimmage += event.yds;
		state.isClockRunning =
			!event.outOfBounds &&
			keepsClockRunning(snap, CLOCK_RUNNING_AFTER.completion);
	},
	pssInc: (_event, state) => {
		state.isClockRunning = false;
	},
};

const TURNOVER_TRANSITIONS: Transitions = {
	penalty: enforcePenalty,
	possessionChange: changePossession,
	touchbackInt: (_event, state) => {
		state.scrimmage = SCRIMMAGE_TOUCHBACK;
	},
	int: (event, state) => advance(state, event.ydsReturn),
	twoPointConversion: (event, state) => {
		state.twoPointConversionTeam = event.t;
	},
	twoPointConversionDone: finishConversion,
	defSft: (_event, state) => {
		state.awaitingKickoff = state.o;
		state.scrimmage = SCRIMMAGE_KICKOFF_SAFETY;
		state.awaitingAfterSafety = true;
		state.isClockRunning = false;
	},
	fmb: (event, state) => advance(state, event.yds),
	fmbRec: recoverFumble,
	newDrive: (_event, state) => {
		state.currentDrive = state.o;
	},
};

const TRANSITIONS: Transitions = {
	...KICKING_TRANSITIONS,
	...SCRIMMAGE_TRANSITIONS,
	...TURNOVER_TRANSITIONS,
};

const touchbackIsPossible = (state: State, event: PlayEvent) => {
	if (state.scrimmage <= 0) {
		return event.type === "int" || (event.type === "fmbRec" && event.lost);
	}
	return state.scrimmage >= 100 && event.type === "p";
};

const safetyIsPossible = (state: State, event: PlayEvent) =>
	state.scrimmage <= 0 &&
	(SAFETY_IS_POSSIBLE.has(event.type) ||
		(event.type === "fmbRec" && !event.lost));

// A ball in the end zone need not end the play, a returner can still run it out, so only the events that can end there count
const outcomeOf = (state: State, event: PlayEvent): EventOutcome => {
	const outcome = {
		safety: safetyIsPossible(state, event),
		td: state.scrimmage >= 100 && TOUCHDOWN_IS_POSSIBLE.has(event.type),
		touchback: touchbackIsPossible(state, event),
	};
	if (event.type === "fmbRec" && state.scrimmage <= 0) {
		if (event.lost) {
			state.scrimmage = SCRIMMAGE_TOUCHBACK;
			outcome.touchback = true;
		} else {
			outcome.safety = true;
		}
		state.isClockRunning = false;
	}
	return outcome;
};

const stillEarlyInOvertime = (state: State) =>
	state.overtimeState === "initialKickoff" ||
	state.overtimeState === "firstPossession";

const otherTeam = (t: TeamNum): TeamNum => (t === 0 ? 1 : 0);

// Events that end overtime at once, without waiting for the possession to change. A failed try uses event.t, since possession may have changed during it
const endsOvertime = (state: State, event: PlayEvent) => {
	if (event.type.endsWith("TD")) {
		return stillEarlyInOvertime(state) && state.overtimeType !== "bothPossess";
	}
	if (event.type === "defSft") {
		return stillEarlyInOvertime(state);
	}
	if ((event.type === "fg" || event.type === "xp") && !event.made) {
		return state.pts[state.o] < state.pts[state.d];
	}
	if (event.type === "twoPointConversionDone" && !event.made) {
		return state.pts[event.t] < state.pts[otherTeam(event.t)];
	}
	return false;
};

const addPoints = (state: State, event: PlayEvent) => {
	const pts = getPts(event, state.twoPointConversionTeam !== undefined);
	if (pts === undefined) {
		return;
	}
	const t = event.type === "defSft" ? state.d : state.o;
	state.pts[t] += pts;
	const decides =
		state.overtimeState === "secondPossession" ||
		(state.overtimeState !== undefined && state.overtimeType === "suddenDeath");
	if (decides && state.pts[t] > state.pts[otherTeam(t)]) {
		state.overtimeState = "over";
	}
};

// The TD reset of the down keeps a scored play from reading as a turnover on downs
const markTouchdown = (state: State) => {
	state.awaitingAfterTouchdown = true;
	state.isClockRunning = false;
	state.down = 1;
};

export const updateState = (
	snap: Snap,
	state: State,
	event: PlayEvent,
): EventOutcome => {
	const transition = TRANSITIONS[event.type] as
		| Transition<PlayType>
		| undefined;
	transition?.(event, state, snap);
	if (event.type.endsWith("TD")) {
		markTouchdown(state);
	}
	const outcome = outcomeOf(state, event);
	if (state.overtimeState !== undefined && endsOvertime(state, event)) {
		state.overtimeState = "over";
	}
	addPoints(state, event);
	return outcome;
};

const ballInEndZone = (state: State) =>
	state.scrimmage >= 100 || state.scrimmage <= 0;

// No down is counted after a score or during a try, see issue #396. A change of possession gets a fresh first down from the new spot, so a team is not left with 1st and 10 at the 4
export const checkDownAtEndOfPlay = (state: State) => {
	if (ballInEndZone(state)) {
		return;
	}
	if (state.awaitingAfterTouchdown || state.awaitingAfterSafety) {
		return;
	}
	if (state.numPossessionChanges > 0) {
		state.newFirstDown();
		return;
	}
	state.toGo = state.firstDownLine - state.scrimmage;
	if (state.toGo <= 0) {
		state.newFirstDown();
	}
	state.turnoverOnDowns = state.down > 4;
	if (state.turnoverOnDowns) {
		state.possessionChange();
	}
};
