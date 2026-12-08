import type { Anim } from "../sim.ts";
import type { AnimContext, AnimEntity } from "../types.ts";
import { skinnedTuning as T } from "./animator.tuning.ts";
import { CLIPS } from "./asset.generated.ts";
import { loop, once } from "./clock.ts";
import { cycleLayer, gaitLayers, speedOf } from "./gait.ts";
import type { Mix } from "./gait.ts";
import type { Memory } from "./memory.ts";
import type { Travel } from "./travel.ts";
import type { BallGrip, ClipName, Grip, Layer } from "./types.ts";

interface Half {
	key: string;
	layers: Layer[];
}

export interface Move {
	lower: Half;
	upper: Half;
	ball: BallGrip;
	impact: boolean;
}

export interface Moment {
	e: AnimEntity;
	travel: Travel;
	ctx: AnimContext;
	memory: Memory;
	mix: Mix[] | null;
	phase: number;
	now: number;
}

const STANCES: Partial<Record<Anim, ClipName>> = {
	stance3: "stance",
	stance2: "stance2",
	ready: "ready",
	huddle: "huddle",
	stanceQB: "stanceQB",
	stanceGun: "stanceGun",
	kneel: "kneel",
	hold: "hold",
	celebrate: "celebrate",
	signal: "celebrate",
};
const PLANTED: readonly Anim[] = ["kneel", "hold", "celebrate"];
const NO_CARRY: readonly Anim[] = [
	"throw",
	"kick",
	"hold",
	"kneel",
	"down",
	"celebrate",
];

const holding = (grip: Grip): BallGrip => ({ from: grip, to: grip, mix: 0 });
const whole = (layer: Layer, ball: Grip = "carry", impact = false): Move => {
	const half = { key: layer.clip, layers: [layer] };
	return { lower: half, upper: half, ball: holding(ball), impact };
};
const gait = (m: Moment): Half => ({
	key: m.mix ? "gait:" + m.mix[0]!.clip : "idle",
	layers: gaitLayers(m.mix, m.phase, m.now, speedOf(m.travel)),
});

/** Anything played on a player who is travelling keeps the legs stepping underneath it. */
function posed(m: Moment, layer: Layer, ball: Grip = "carry"): Move {
	if (!m.mix) {
		return whole(layer, ball);
	}
	return {
		lower: gait(m),
		upper: { key: layer.clip, layers: [layer] },
		ball: holding(ball),
		impact: false,
	};
}

function onTheGround({ e, memory }: Moment): Move | null {
	if (memory.state === "down") {
		return whole(once(memory.fall, e.animT), "carry", true);
	}
	if (memory.state === "dive") {
		const clip = memory.partner ? "tackle" : "miss";
		return whole(
			once(clip, e.animT + (memory.partner ? CLIPS.tackle.event : 0)),
			"carry",
			true,
		);
	}
	return memory.rising
		? whole(once(memory.rising.clip, memory.rising.time))
		: null;
}

function catching(m: Moment): Move {
	const { e, ctx, memory } = m;
	const clip = memory.catching,
		event = CLIPS[clip].event;
	const time = ctx.ballEta !== null ? event - ctx.ballEta : event + e.animT;
	return posed(m, once(clip, time));
}

function setPiece(m: Moment): Move | null {
	const { e, now, memory } = m;
	if (e.anim === "throw") {
		return posed(
			m,
			once("throw", e.animT + CLIPS.throw.event - T.throwReleaseSeconds),
			"throw",
		);
	}
	if (
		e.anim === "kick" &&
		!(e.animT >= T.kickRunOutSeconds && speedOf(m.travel) > T.standingSpeed)
	) {
		return memory.punting
			? whole(once("punt", e.animT), "rightPalm")
			: whole(once("kick", e.animT));
	}
	if (memory.state === "catch") {
		return catching(m);
	}
	const stance = STANCES[e.anim];
	const still = !m.mix;
	if (stance && (still || PLANTED.includes(e.anim))) {
		return whole(loop(stance, now));
	}
	if (e.anim === "block" && still) {
		return whole(loop("block", now));
	}
	return null;
}

function securing(m: Moment, time: number): Move {
	const clip = m.memory.catching,
		info = CLIPS[clip];
	const at = info.event + time,
		[start, end] = info.tuck;
	const from: Grip = info.hands.length > 1 ? "palms" : "rightPalm";
	const upper = { key: "secure", layers: [once(clip, at)] };
	const ball = {
		from,
		to: "carry" as const,
		mix: Math.min(1, Math.max(0, (at - start) / (end - start))),
	};
	return { lower: gait(m), upper, ball, impact: false };
}

function moving(m: Moment): Move {
	const lower = gait(m);
	const upper =
		m.e.anim === "block"
			? { key: "block", layers: [loop("block", m.now)] }
			: lower;
	return { lower, upper, ball: holding("carry"), impact: false };
}

function withBall(m: Moment, move: Move): Move {
	const { e, ctx, travel } = m;
	if (!e.hasBall || NO_CARRY.includes(e.anim) || m.memory.state !== "up") {
		return move;
	}
	const speed = speedOf(travel);
	if (
		ctx.qbHold === e ||
		(speed >= T.standingSpeed && speed < T.twoHandSpeed)
	) {
		return {
			...move,
			upper: { key: "qbSet", layers: [loop("qbSet", m.now)] },
			ball: holding("palms"),
		};
	}
	const cradled = speed < T.standingSpeed;
	const upper = cradled
		? { key: "cradle", layers: [loop("cradle", m.now)] }
		: { key: "carry", layers: [cycleLayer("carry", m.phase)] };
	return { ...move, upper, ball: holding("carry") };
}

export function chooseMove(m: Moment): Move {
	const ground = onTheGround(m);
	if (ground) {
		return ground;
	}
	if (m.memory.securing !== null) {
		return securing(m, m.memory.securing);
	}
	return withBall(m, setPiece(m) ?? moving(m));
}
