import { stepLive } from "../core/live.ts";
import { place } from "../core/units.ts";
import { halt } from "../movement/steer.ts";
import { ALL_DCALLS, ALL_PLAYS } from "../playcall/book.ts";
import { mkScrim } from "../plays/scrimmage.ts";
import type { GameState, ScrimPlay } from "../types.ts";
import { watchSnap } from "./blocks.ts";
import { toOutcome } from "./outcome.ts";
import { createState } from "./state.ts";
import type { SnapOutcome, SnapSetup } from "./types.ts";

const STEP_SECONDS = 1 / 120;
const SNAP_LIMIT_SECONDS = 25;

const calls = (setup: SnapSetup) => {
	const play = ALL_PLAYS.find((p) => p.id === setup.play);
	const coverage = ALL_DCALLS.find((c) => c.id === setup.coverage);
	if (!play || !coverage) {
		throw new Error(`Unknown call ${setup.play} against ${setup.coverage}`);
	}
	return { play, coverage };
};

const snapBall = (setup: SnapSetup) => {
	const { play: entry, coverage } = calls(setup);
	// mkScrim reads the state before the play it returns is attached to it
	const state = createState(setup) as GameState;
	const play = mkScrim(state, entry, coverage, setup.mirror);
	state.play = play;
	place(state, play);
	for (const e of state.ents) {
		e.x = e.pre!.x;
		e.z = e.pre!.z;
		e.vx = e.vz = 0;
		halt(e);
	}
	play.snap();
	return { state, play };
};

const blowDead = (state: GameState, play: ScrimPlay) => {
	if (play.thrown && !play.caught) {
		play.finish({ end: "inc" });
		return;
	}
	const carrier = state.ball.carrier ?? play.qb;
	play.finish({ end: "tackle", x: carrier.x, z: carrier.z, carrier });
};

export const resolveWithin = (
	setup: SnapSetup,
	seconds: number,
): SnapOutcome => {
	const { state, play } = snapBall(setup);
	const watch = watchSnap(state, play);
	while (!play.over && play.t < seconds) {
		stepLive(state, STEP_SECONDS);
		watch.observe();
	}
	if (!play.over) {
		blowDead(state, play);
	}
	return toOutcome({ setup, state, play, result: play.res! }, watch);
};

export const resolveSnap = (setup: SnapSetup): SnapOutcome =>
	resolveWithin(setup, SNAP_LIMIT_SECONDS);
