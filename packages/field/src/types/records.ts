import type { XZ, Anim, BallState } from "./base.ts";

/* Ball position and velocity in a replay frame: x y z vx vy vz */
type BallFrame = [number, number, number, number, number, number];

/* One recorded frame, about 60 per second */
export interface ReplayFrame {
	f: Float32Array; // 22 entities x 7 floats: x z face vx vz animT down(0 or 1)
	a: Anim[]; // 22 anims, 'celebrate' wins over anim
	c: number; // carrier as team * 11 + slot, -1 when nobody holds the ball
	b: BallFrame;
	s: BallState;
	land: XZ | null; // landing spot while the ball is in the air
}
