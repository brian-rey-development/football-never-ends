import { NFL_PERIODS } from "./constants.ts";
import type { LogSnap } from "./types.ts";

// The sim does not spike the ball, so a spike is not a snap it can call a timeout after
const TIMEOUT_KINDS = new Set(["pass", "run", "kneel"]);

// A snap is taken to run its period out when no snap of the same period follows it
export const runsOutPeriod = (s: LogSnap, next: LogSnap | undefined) =>
	next === undefined || next.game !== s.game || next.quarter !== s.quarter;

// The snaps the sim can call a timeout after: not a score, not a play that runs the period to zero, not a kick or a spike. The NFL calls timeouts after others, and the target counts only these so the sim is held to what it can produce.
export const isCallable = (s: LogSnap, next: LogSnap | undefined) =>
	TIMEOUT_KINDS.has(s.kind) && !s.scored && !runsOutPeriod(s, next);

// The snaps the timeout rates are fitted on, which are the callable ones in regulation whose clock class the log knows
export const isExposure = (s: LogSnap, next: LogSnap | undefined) =>
	s.quarter <= NFL_PERIODS && s.clockClass !== "unknown" && isCallable(s, next);

// The callable snaps in regulation that went out of bounds with a timeout after them, whose clock class the log cannot tell. Their timeouts are real, so the rates take them in with the class split by how often an out of bounds play of that period and minute stops the clock, see unknownSplit in timeoutFit.ts.
export const isUnknownExposure = (s: LogSnap, next: LogSnap | undefined) =>
	s.quarter <= NFL_PERIODS && s.clockClass === "unknown" && isCallable(s, next);
