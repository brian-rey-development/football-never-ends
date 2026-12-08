import type { AnimEntity } from "../types.ts";
import { skinnedTuning as T } from "./animator.tuning.ts";

export type Travel = Pick<AnimEntity, "vx" | "vz" | "face">;

export interface Ground {
	x: number;
	z: number;
	vx: number;
	vz: number;
}

/** The sim also walks players into place by writing their position, so the feet follow the ground covered. */
export function travelOf(ground: Ground, e: AnimEntity, dt: number): Travel {
	const dx = e.x - ground.x,
		dz = e.z - ground.z;
	const jumped = Math.hypot(dx, dz) > T.teleportDistance;
	if (dt > 0) {
		const k = jumped ? 1 : 1 - Math.exp(-dt * T.travelResponse);
		ground.vx += ((jumped ? 0 : dx / dt) - ground.vx) * k;
		ground.vz += ((jumped ? 0 : dz / dt) - ground.vz) * k;
		ground.x = e.x;
		ground.z = e.z;
	}
	const covered = Math.hypot(ground.vx, ground.vz);
	return covered > Math.hypot(e.vx, e.vz) + T.travelMargin
		? { vx: ground.vx, vz: ground.vz, face: e.face }
		: e;
}
