import { GRAV } from "../core/constants.ts";
import { clamp, lerp } from "../core/math.ts";
import type {
	Ball,
	BallTransferCallback,
	Entity,
	GameState,
} from "../types.ts";

export function give(g: GameState, e: Entity): void {
	const b: Ball = g.ball;
	if (b.carrier) {
		b.carrier.hasBall = false;
	}
	b.carrier = e;
	b.state = "held";
	e.hasBall = true;
}

export function xfer(
	g: GameState,
	to: Entity,
	T: number,
	cb?: BallTransferCallback | null,
	arc?: number,
): void {
	const b: Ball = g.ball;
	if (b.carrier) {
		b.carrier.hasBall = false;
		b.carrier = null;
	}
	b.state = "xfer";
	b.xf = {
		x: b.x,
		y: b.y,
		z: b.z,
		to,
		T,
		t: 0,
		cb: cb as BallTransferCallback | null,
		arc: arc || 0.4,
	};
}

export function launch(
	g: GameState,
	tx: number,
	ty: number,
	tz: number,
	T: number,
	from?: { x: number; y: number; z: number } | null,
): void {
	const b: Ball = g.ball;
	if (b.carrier) {
		b.carrier.hasBall = false;
		b.carrier = null;
	}
	if (from) {
		b.x = from.x;
		b.y = from.y;
		b.z = from.z;
	}
	b.vx = (tx - b.x) / T;
	b.vz = (tz - b.z) / T;
	b.vy = (ty - b.y + 0.5 * GRAV * T * T) / T;
	b.state = "air";
	b.air = 0;
}

export function stepBall(g: GameState, dt: number): void {
	const b: Ball = g.ball;
	if (b.state === "held") {
		const c: Entity = b.carrier!;
		b.x = c.x;
		b.z = c.z;
		b.y = 1.15;
		b.vx = c.vx;
		b.vz = c.vz;
	} else if (b.state === "air" || b.state === "loose") {
		b.air += dt;
		b.vy -= GRAV * dt;
		b.x += b.vx * dt;
		b.y += b.vy * dt;
		b.z += b.vz * dt;
		if (b.y < 0.14) {
			b.y = 0.14;
			if (Math.abs(b.vy) < 1.2) {
				b.vy = 0;
				b.vx *= Math.pow(0.05, dt);
				b.vz *= Math.pow(0.05, dt);
			} else {
				b.vy = -b.vy * 0.42;
				b.vx *= 0.55;
				b.vz *= 0.55;
			}
			b.state = "loose";
		}
	} else if (b.state === "xfer") {
		const f = b.xf!;
		f.t += dt;
		const k: number = clamp(f.t / f.T, 0, 1);
		b.x = lerp(f.x, f.to.x, k);
		b.z = lerp(f.z, f.to.z, k);
		b.y = lerp(f.y, 1.1, k) + Math.sin(k * Math.PI) * f.arc;
		if (k >= 1) {
			give(g, f.to);
			if (f.cb) {
				f.cb();
			}
		}
	}
}
