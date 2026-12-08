import { moveEnt, separate } from "../movement/move.ts";
import { stepBall } from "../movement/ball.ts";
import { halt } from "../movement/steer.ts";
import type { Entity, GameState, ReplayFrame } from "../types.ts";
import { record } from "./live.ts";

const STEP_SECONDS = 1 / 60;
const AFTERMATH_SECONDS = 2.2;

const windDown = (e: Entity, t: number) => {
	if (e.down && e.animT > 1.5 && t > 1.2) {
		e.down = false;
		e.anim = "auto";
		e.animT = 0;
	}
	if (e.anim === "dive" && e.animT > 1.1) {
		e.anim = "auto";
	}
	if (
		e.anim === "block" ||
		(e.anim === "catch" && e.animT > 0.6) ||
		(e.anim === "throw" && e.animT > 0.7)
	) {
		e.anim = "auto";
	}
};

const slow = (e: Entity, t: number) => {
	if (e.celebrate) {
		e.anim = "celebrate";
		halt(e);
	} else if (t < 0.5 && !e.down) {
		e.dvx *= 0.9;
		e.dvz *= 0.9;
	} else {
		halt(e);
	}
};

const stepAfter = (g: GameState, t: number) => {
	for (const e of g.ents) {
		e.animT += STEP_SECONDS;
		if (e.stun > 0) {
			e.stun -= STEP_SECONDS;
		}
		windDown(e, t);
		e.engagedBy = null;
		e.engaging = null;
		e.backpedal = false;
		e.faceTo = null;
		slow(e, t);
		moveEnt(g, e, STEP_SECONDS);
	}
	separate(g, 0.6);
	stepBall(g, STEP_SECONDS);
};

// What is seen once the whistle blows: tackles finish, players get up and pull up. Nothing here changes the result
export const playOut = (g: GameState): ReplayFrame[] => {
	const played = g.rec.length;
	const steps = Math.round(AFTERMATH_SECONDS / STEP_SECONDS);
	for (let i = 1; i <= steps; i++) {
		stepAfter(g, i * STEP_SECONDS);
		record(g);
	}
	return g.rec.splice(played);
};
