import { record, stepLive } from "../core/live.ts";
import { hyp } from "../core/math.ts";
import { playOut } from "../core/post.ts";
import { place, side } from "../core/units.ts";
import { halt } from "../movement/steer.ts";
import { ALL_DCALLS, ALL_PLAYS } from "../playcall/book.ts";
import { mkScrim } from "../plays/scrimmage.ts";
import type { Entity, GameState, ScrimPlay } from "../types.ts";
import { watchSnap } from "./blocks.ts";
import { applyBox } from "./box.ts";
import { toOutcome } from "./outcome.ts";
import { createState } from "./state.ts";
import type { SnapOutcome, SnapSetup } from "./types.ts";

const STEP_SECONDS = 1 / 120;
const SNAP_LIMIT_SECONDS = 25;

const PLAYERS_PER_SIDE = 11;

const validate = ({ seed, offense, defense }: SnapSetup) => {
	if (!Number.isInteger(seed)) {
		throw new Error(`The snap seed must be an integer, not ${seed}`);
	}
	const ids = new Set([...offense, ...defense].map((player) => player.id));
	const full = [offense, defense].every((s) => s.length === PLAYERS_PER_SIDE);
	if (!full || ids.size !== 2 * PLAYERS_PER_SIDE) {
		throw new Error("Each side needs eleven different players");
	}
};

const calls = (setup: SnapSetup) => {
	const play = ALL_PLAYS.find((p) => p.id === setup.play);
	const coverage = ALL_DCALLS.find((c) => c.id === setup.coverage);
	if (!play || !coverage) {
		throw new Error(`Unknown call ${setup.play} against ${setup.coverage}`);
	}
	return { play, coverage };
};

const snapBall = (setup: SnapSetup) => {
	validate(setup);
	const { play: entry, coverage } = calls(setup);
	// mkScrim reads the state before the play it returns is attached to it
	const state = createState(setup) as GameState;
	const play = mkScrim(state, entry, coverage, setup.mirror);
	state.play = play;
	applyBox(side(state, play.def), play, setup.box, coverage.blitz);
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

const goDown = (state: GameState, play: ScrimPlay, gain: number) => {
	const carrier = state.ball.carrier;
	const running = play.handed || play.caught || play.scramble;
	if (!running || !carrier || carrier.team !== play.off) {
		return;
	}
	if (carrier.x * play.d >= (play.los + gain * play.d) * play.d) {
		carrier.down = true;
		carrier.anim = "down";
		carrier.animT = 0;
		play.finish({ end: "tackle", x: carrier.x, z: carrier.z, carrier });
	}
};

const CELEBRATE_WITHIN_YARDS = 14;

// The scorer and the teammates close enough to join in
const celebrate = (state: GameState, scorer: Entity) => {
	for (const e of side(state, scorer.team)) {
		if (hyp(e.x - scorer.x, e.z - scorer.z) < CELEBRATE_WITHIN_YARDS) {
			e.celebrate = true;
		}
	}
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
		if (setup.goDownAt !== undefined && !play.over) {
			goDown(state, play, setup.goDownAt);
		}
	}
	if (!play.over) {
		blowDead(state, play);
	}
	// The last step may fall between two frames, and the track has to show how the play ended
	record(state);
	const outcome = toOutcome({ setup, state, play, result: play.res! }, watch);
	if (outcome.end === "touchdown") {
		celebrate(state, play.res!.carrier!);
	}
	return { ...outcome, aftermath: playOut(state) };
};

export const resolveSnap = (setup: SnapSetup): SnapOutcome =>
	resolveWithin(setup, SNAP_LIMIT_SECONDS);
