import type { Position } from "./base.ts";

/* Ratings are 0..1 except spd, which is yards per second. */
export type FieldRatings = {
	spd: number;
	thr: number; // throwing
	hands: number;
	elu: number; // elusiveness
	blk: number; // blocking
	shed: number; // shedding blocks
	tkl: number; // tackling
	cov: number; // coverage
	kick: number;
};

export type FieldPlayer = FieldRatings & {
	id: number;
	num: number; // jersey number
	name: string;
	pos: Position;
};
