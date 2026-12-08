import type { AnimEntity, AnimContext } from "../types.ts";
import { skinnedTuning as T } from "./animator.tuning.ts";
import { CLIPS } from "./asset.generated.ts";
import { speedOf } from "./gait.ts";
import { createFade } from "./fade.ts";
import type { Fade } from "./fade.ts";
import { findPartner } from "./pair.ts";
import type { Partner } from "./pair.ts";

type FallClip = "tackled" | "fallForward";
type CatchClip = "catch" | "catchRun" | "oneHand";
type RiseClip = "getUpFront" | "getUpBack";
type State = "up" | "down" | "dive" | "catch";

export interface Memory {
	state: State;
	x: number;
	z: number;
	hadBall: boolean;
	punting: boolean;
	fall: FallClip;
	partner: Partner | null;
	catching: CatchClip;
	securing: number | null;
	rising: { clip: RiseClip; time: number } | null;
	offset: { x: number; z: number; face: number; left: number };
	lower: Fade;
	upper: Fade;
}

export const createMemory = (e: Pick<AnimEntity, "x" | "z">): Memory => ({
	state: "up",
	x: e.x,
	z: e.z,
	hadBall: false,
	punting: false,
	fall: "fallForward",
	partner: null,
	catching: "catch",
	securing: null,
	rising: null,
	offset: { x: 0, z: 0, face: 0, left: 0 },
	lower: createFade(),
	upper: createFade(),
});

const stateOf = (e: AnimEntity): State =>
	e.down || e.anim === "down"
		? "down"
		: e.anim === "dive"
			? "dive"
			: e.anim === "catch"
				? "catch"
				: "up";

function catchFor(e: AnimEntity, ctx: AnimContext): CatchClip {
	if (speedOf(e) < T.runningCatchSpeed) {
		return "catch";
	}
	const reach = ctx.look ? Math.hypot(ctx.look.x - e.x, ctx.look.z - e.z) : 0;
	const stretched =
		ctx.ballEta !== null &&
		reach / Math.max(ctx.ballEta, 0.1) > speedOf(e) * T.oneHandReach + 14;
	return stretched ? "oneHand" : "catchRun";
}

function fall(memory: Memory, e: AnimEntity, ctx: AnimContext): void {
	memory.partner = findPartner(e, ctx.players, false);
	memory.fall = memory.partner?.front ? "tackled" : "fallForward";
}

function standUp(memory: Memory, was: State): void {
	const back = was === "down" && memory.fall === "tackled";
	memory.rising = { clip: back ? "getUpBack" : "getUpFront", time: 0 };
}

function enter(
	memory: Memory,
	next: State,
	e: AnimEntity,
	ctx: AnimContext,
): void {
	const was = memory.state;
	if (
		(was === "down" || was === "dive") &&
		next !== "down" &&
		next !== "dive"
	) {
		standUp(memory, was);
	}
	if (next === "down") {
		fall(memory, e, ctx);
	}
	if (next === "dive") {
		memory.partner = findPartner(e, ctx.players, true);
	}
	if (next === "catch") {
		memory.catching = catchFor(e, ctx);
	}
	if (next === "down" || next === "dive") {
		memory.rising = memory.securing = null;
	}
	memory.state = next;
}

function advanceTimers(memory: Memory, e: AnimEntity, dt: number): void {
	const rising = memory.rising;
	if (rising) {
		rising.time += dt * (speedOf(e) > T.riseHurrySpeed ? T.riseHurry : 1);
		if (rising.time >= CLIPS[rising.clip].duration) {
			memory.rising = null;
		}
	}
	if (memory.securing === null) {
		return;
	}
	memory.securing += dt;
	const info = CLIPS[memory.catching];
	if (!e.hasBall || info.event + memory.securing >= info.tuck[1]) {
		memory.securing = null;
	}
}

export function remember(
	memory: Memory,
	e: AnimEntity,
	dt: number,
	ctx: AnimContext,
): Memory {
	const jumped =
		Math.hypot(e.x - memory.x, e.z - memory.z) > T.teleportDistance;
	const kept = jumped ? createMemory(e) : memory;
	const next = stateOf(e);
	const caught =
		e.hasBall && !kept.hadBall && (kept.state === "catch" || next === "catch");
	if (next !== kept.state) {
		enter(kept, next, e, ctx);
	}
	advanceTimers(kept, e, dt);
	if (caught) {
		kept.securing = 0;
	}
	kept.punting = e.anim === "kick" && (kept.punting || e.hasBall);
	kept.x = e.x;
	kept.z = e.z;
	kept.hadBall = e.hasBall;
	return kept;
}
