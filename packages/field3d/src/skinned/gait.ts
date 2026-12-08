import type { AnimEntity } from "../types.ts";
import type { Travel } from "./travel.ts";
import { skinnedTuning as T } from "./animator.tuning.ts";
import { CLIPS } from "./asset.generated.ts";
import { loop } from "./clock.ts";
import type { Layer } from "./types.ts";

type CycleName =
	| "walk"
	| "jog"
	| "sprint"
	| "backpedal"
	| "shuffleLeft"
	| "shuffleRight";

export interface Mix {
	clip: CycleName;
	weight: number;
}

const strikeOf = (clip: CycleName | "carry"): number => {
	const info = CLIPS[clip];
	return "strike" in info ? info.strike : 0;
};

const blend = (
	slow: CycleName,
	fast: CycleName,
	from: number,
	to: number,
	speed: number,
): Mix[] => {
	const t = Math.min(1, Math.max(0, (speed - from) / (to - from)));
	if (t <= 0) {
		return [{ clip: slow, weight: 1 }];
	}
	if (t >= 1) {
		return [{ clip: fast, weight: 1 }];
	}
	return [
		{ clip: slow, weight: 1 - t },
		{ clip: fast, weight: t },
	];
};

const forwardMix = (speed: number): Mix[] =>
	speed < T.jogFromSpeed
		? blend("walk", "jog", T.walkTopSpeed, T.jogFromSpeed, speed)
		: blend("jog", "sprint", T.jogTopSpeed, T.sprintFromSpeed, speed);

export const speedOf = (e: Pick<AnimEntity, "vx" | "vz">): number =>
	Math.hypot(e.vx, e.vz);

export function gaitMix(e: Travel): Mix[] | null {
	const speed = speedOf(e);
	if (speed < T.standingSpeed) {
		return null;
	}
	const forward = e.vx * Math.cos(e.face) + e.vz * Math.sin(e.face);
	const left = e.vx * Math.sin(e.face) - e.vz * Math.cos(e.face);
	if (forward < -T.backpedalRatio * speed) {
		return [{ clip: "backpedal", weight: 1 }];
	}
	if (Math.abs(left) > T.shuffleRatio * speed && speed < T.shuffleTopSpeed) {
		return [{ clip: left > 0 ? "shuffleLeft" : "shuffleRight", weight: 1 }];
	}
	return forwardMix(speed);
}

const strideScale = (clip: CycleName): number =>
	clip === "walk"
		? T.walkStride
		: clip === "jog"
			? T.jogStride
			: clip === "sprint"
				? T.sprintStride
				: 1;

/** A slow player takes short steps: the cycle shrinks toward the idle pose and turns over to match. */
const strideOf = (speed: number): number =>
	Math.min(1, Math.max(T.minStride, speed / T.fullStrideSpeed));

export function advancePhase(
	phase: number,
	e: Travel,
	mix: Mix[] | null,
	scale: number,
	dt: number,
): number {
	if (!mix) {
		return phase;
	}
	let stride = 0;
	for (const m of mix) {
		stride +=
			CLIPS[m.clip].speed *
			scale *
			CLIPS[m.clip].duration *
			strideScale(m.clip) *
			m.weight;
	}
	return (
		(phase +
			Math.min(
				T.maxCadence * dt,
				(speedOf(e) * dt) / (stride * strideOf(speedOf(e))),
			)) %
		1
	);
}

export const cycleLayer = (
	clip: CycleName | "carry",
	phase: number,
	weight = 1,
): Layer => loop(clip, (phase + strikeOf(clip)) * CLIPS[clip].duration, weight);

export function gaitLayers(
	mix: Mix[] | null,
	phase: number,
	now: number,
	speed: number,
): Layer[] {
	if (!mix) {
		return [loop("idle", now)];
	}
	const stride = strideOf(speed);
	const steps = mix.map((m) => cycleLayer(m.clip, phase, m.weight * stride));
	return stride < 1 ? [...steps, loop("idle", now, 1 - stride)] : steps;
}
