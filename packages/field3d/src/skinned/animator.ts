import type { AnimContext, AnimEntity } from "../types.ts";
import { skinnedTuning as T } from "./animator.tuning.ts";
import { crossfade } from "./fade.ts";
import {
	chestTwist,
	eased,
	legsHeading,
	twistLimit,
	wrapAngle,
} from "./heading.ts";
import { advancePhase, gaitMix, speedOf } from "./gait.ts";
import { createMemory, remember } from "./memory.ts";
import { travelOf } from "./travel.ts";
import type { Ground } from "./travel.ts";
import type { Memory } from "./memory.ts";
import { chooseMove } from "./moves.ts";
import { easePlace, pairedPlace } from "./pair.ts";
import type { Placement, SkinnedFrame } from "./types.ts";

const PHASE_STRIDE = 0.37;
const CLOCK_STRIDE = 1.7;

/** Turns entity state into weighted clips for the two halves of the body. It never touches three.js. */
export class SkinnedAnimator {
	private memory: Memory | null = null;
	private phase: number;
	private readonly offset: number;
	private ground: Ground | null = null;
	private heading: number | null = null;
	private twist = 0;

	constructor(seedIndex: number) {
		this.phase = (seedIndex * PHASE_STRIDE) % 1;
		this.offset = seedIndex * CLOCK_STRIDE;
	}

	update(
		e: AnimEntity,
		dt: number,
		now: number,
		ctx: AnimContext,
		scale: number,
	): SkinnedFrame {
		const memory = (this.memory = remember(
			this.memory ?? createMemory(e),
			e,
			dt,
			ctx,
		));
		const travel = travelOf(
			(this.ground ??= { x: e.x, z: e.z, vx: 0, vz: 0 }),
			e,
			dt,
		);
		const course = legsHeading(travel),
			steps = { vx: travel.vx, vz: travel.vz, face: course };
		const mix = gaitMix(steps);
		this.phase = advancePhase(this.phase, steps, mix, scale, dt);
		const move = chooseMove({
			e,
			travel,
			ctx,
			memory,
			mix,
			phase: this.phase,
			now: now + this.offset,
		});
		const seconds = move.impact ? T.impactFadeSeconds : T.fadeSeconds;
		const stepping = move.lower.key.startsWith("gait:");
		return {
			lower: crossfade(
				memory.lower,
				move.lower.key,
				move.lower.layers,
				seconds,
				dt,
			),
			upper: crossfade(
				memory.upper,
				move.upper.key,
				move.upper.layers,
				seconds,
				dt,
			),
			ball: move.ball,
			...this.turned(
				memory,
				e,
				stepping ? course : e.face,
				dt,
				placeOf(memory, e, ctx, dt, scale),
				twistLimit(speedOf(travel), memory.state === "catch"),
			),
		};
	}

	/** The hips ease toward their target in every upright pose, so a change of clip never snaps the body round. */
	private turned(
		memory: Memory,
		e: AnimEntity,
		target: number,
		dt: number,
		place: Placement,
		limit: number,
	): Pick<SkinnedFrame, "place" | "twist"> {
		const grounded =
			memory.state === "down" ||
			memory.state === "dive" ||
			memory.rising !== null;
		this.heading = grounded
			? e.face
			: eased(this.heading ?? e.face, target, dt);
		const face = place.face + wrapAngle(this.heading - e.face);
		this.twist = grounded
			? 0
			: chestTwist(this.twist, this.heading, e.face, limit, dt);
		return { place: { ...place, face }, twist: this.twist };
	}
}

/** A tackler is drawn against the carrier, then eases back to where the sim has them. */
function placeOf(
	memory: Memory,
	e: AnimEntity,
	ctx: AnimContext,
	dt: number,
	scale: number,
): Placement {
	const own = { x: e.x, z: e.z, face: e.face },
		offset = memory.offset;
	const partner = memory.state === "dive" ? memory.partner : null;
	if (partner) {
		const target = pairedPlace(
			ctx.players[partner.index]!,
			partner.front,
			e.animT,
			scale,
		);
		const place = easePlace(
			own,
			target,
			Math.min(1, e.animT / T.pairEaseSeconds),
		);
		Object.assign(offset, {
			x: place.x - e.x,
			z: place.z - e.z,
			face: place.face - e.face,
			left: T.releaseEaseSeconds,
		});
		return place;
	}
	if (offset.left <= 0) {
		return own;
	}
	offset.left -= dt;
	const t = Math.max(0, offset.left / T.releaseEaseSeconds);
	return easePlace(
		own,
		{ x: e.x + offset.x, z: e.z + offset.z, face: e.face + offset.face },
		t,
	);
}
