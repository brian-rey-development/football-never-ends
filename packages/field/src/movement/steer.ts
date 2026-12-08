import { hyp } from "../core/math.ts";
import type { Entity } from "../types.ts";

export function seek(
	e: Entity,
	tx: number,
	tz: number,
	frac?: number,
	arr?: number,
): number {
	const dx: number = tx - e.x,
		dz: number = tz - e.z,
		dist: number = hyp(dx, dz) || 1e-6;
	let sp: number = e.maxSpd * (frac || 1);
	if (arr) {
		sp *= Math.min(1, dist / arr);
	}
	e.dvx = (dx / dist) * sp;
	e.dvz = (dz / dist) * sp;
	return dist;
}

export function halt(e: Entity): void {
	e.dvx = 0;
	e.dvz = 0;
}

export const dist2 = (
	a: { x: number; z: number },
	b: { x: number; z: number },
): number => hyp(a.x - b.x, a.z - b.z);
