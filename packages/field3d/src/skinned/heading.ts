import { skinnedTuning as T } from "./animator.tuning.ts";
import type { Travel } from "./travel.ts";

export const wrapAngle = (a: number): number =>
	Math.atan2(Math.sin(a), Math.cos(a));

const within = (value: number, limit: number): number =>
	Math.max(-limit, Math.min(limit, value));

/** Which way the hips point so that the steps run along the ground covered, wherever the eyes are. */
export function legsHeading(travel: Travel): number {
	const speed = Math.hypot(travel.vx, travel.vz);
	if (speed < T.standingSpeed) {
		return travel.face;
	}
	const course = Math.atan2(travel.vz, travel.vx),
		off = wrapAngle(course - travel.face);
	if (Math.abs(off) > T.backpedalAngle && speed < T.backpedalTopSpeed) {
		return course - Math.PI;
	}
	const sideways = Math.abs(Math.abs(off) - Math.PI / 2) < T.shuffleSlack;
	return sideways && speed < T.shuffleTopSpeed
		? course - (Math.sign(off) * Math.PI) / 2
		: course;
}

export const eased = (from: number, to: number, dt: number): number =>
	from +
	within(
		wrapAngle(to - from) * (1 - Math.exp(-dt * T.turnResponse)),
		T.turnRate * dt,
	);

/** A walking player can look well off the line of travel; a running one keeps the chest nearly square to it. */
export function twistLimit(speed: number, catching: boolean): number {
	const running = Math.min(
		1,
		Math.max(
			0,
			(speed - T.twistFreeSpeed) / (T.twistRunSpeed - T.twistFreeSpeed),
		),
	);
	const limit = T.maxTwist + (T.runningTwist - T.maxTwist) * running;
	return catching ? Math.max(limit, T.catchTwist) : limit;
}

/** How far the chest turns from the hips toward the look, swept at a bounded rate so a change of side never jumps. */
export const chestTwist = (
	from: number,
	hips: number,
	face: number,
	limit: number,
	dt: number,
): number =>
	from + within(within(wrapAngle(face - hips), limit) - from, T.twistRate * dt);
