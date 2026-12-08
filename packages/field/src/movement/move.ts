import { HL, HW } from "../core/constants.ts";
import { clamp, hyp } from "../core/math.ts";
import type { Entity, GameState } from "../types.ts";
import { movementTuning } from "./movement.tuning.ts";

export function moveEnt(g: GameState, e: Entity, dt: number): void {
	if (e.down) {
		e.vx *= Math.pow(movementTuning.downedVelocityDecay, dt);
		e.vz *= Math.pow(movementTuning.downedVelocityDecay, dt);
		e.x += e.vx * dt;
		e.z += e.vz * dt;
		return;
	}
	let ms: number = e.maxSpd * (e.spdMul || 1);
	if (e.hasBall) {
		ms *= movementTuning.ballCarrierSpeedMul;
	}
	if (e.stun > 0) {
		ms *= movementTuning.stunnedSpeedMul;
	}
	if (e.slowT > 0) {
		ms *= movementTuning.slowedSpeedMul;
	}
	if (e.engagedBy) {
		ms *= g.play.engF || movementTuning.engagedSpeedMulDefault;
	}
	if (e.engaging) {
		ms *= 0.6;
	}
	if (e.backpedal) {
		ms *= movementTuning.backpedalSpeedMul;
	}
	let dx: number = e.dvx,
		dz: number = e.dvz;
	const dl: number = hyp(dx, dz);
	if (dl > ms) {
		dx *= ms / dl;
		dz *= ms / dl;
	}
	let ax: number = dx - e.vx,
		az: number = dz - e.vz;
	const al: number = hyp(ax, az),
		am: number = e.acc * dt * (dl < 0.1 ? 1.4 : 1);
	if (al > am) {
		ax *= am / al;
		az *= am / al;
	}
	e.vx += ax;
	e.vz += az;
	e.x += e.vx * dt;
	e.z += e.vz * dt;
	if (!e.hasBall) {
		e.z = clamp(e.z, -HW - 4, HW + 4);
		e.x = clamp(e.x, -HL - 11, HL + 11);
	}
	let tf: number | null = null;
	const sp: number = hyp(e.vx, e.vz);
	if (e.faceAng !== undefined) {
		tf = e.faceAng;
	} else if (e.faceTo) {
		tf = Math.atan2(e.faceTo.z - e.z, e.faceTo.x - e.x);
	} else if (sp > 0.8) {
		tf = Math.atan2(e.vz, e.vx);
	}
	if (tf !== null) {
		let df: number = tf - e.face;
		while (df > Math.PI) {
			df -= 2 * Math.PI;
		}
		while (df < -Math.PI) {
			df += 2 * Math.PI;
		}
		const mt: number = movementTuning.turnRate * dt;
		e.face += clamp(df, -mt, mt);
	}
}

export function separate(g: GameState, k?: number): void {
	const E: Entity[] = g.ents;
	for (let i = 0; i < 22; i++) {
		const a: Entity = E[i]!;
		if (a.down) {
			continue;
		}
		for (let j = i + 1; j < 22; j++) {
			const b: Entity = E[j]!;
			if (b.down) {
				continue;
			}
			const dx: number = b.x - a.x,
				dz: number = b.z - a.z,
				d: number = hyp(dx, dz),
				min: number =
					a.team === b.team && (a.hasBall || b.hasBall)
						? movementTuning.carrierTeammateSeparationRadius
						: movementTuning.separationRadius;
			if (d < min && d > 1e-4) {
				const push: number = (min - d) * 0.5 * (k || 1),
					nx: number = dx / d,
					nz: number = dz / d;
				a.x -= nx * push;
				a.z -= nz * push;
				b.x += nx * push;
				b.z += nz * push;
			}
		}
	}
}
