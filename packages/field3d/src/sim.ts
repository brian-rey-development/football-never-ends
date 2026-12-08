import type { Anim, BallState } from "@fne/field";

export type { Anim, BallState };

// Half the width of the field in yards, the same measure the field engine plays on
export const HW = 26.65;

export type Entity = {
	x: number;
	z: number;
	vx: number;
	vz: number;
	face: number;
	anim: Anim;
	animT: number;
	hasBall: boolean;
	down: boolean;
	slot: number;
	team: 0 | 1;
};
