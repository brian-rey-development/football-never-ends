import type { ANIMS } from "../../../../common/fieldTrack.ts";

type Anim = (typeof ANIMS)[number];

export type Spot = readonly [x: number, z: number];

// Where a man is at a moment, and what he starts acting out there
export type Key = { t: number; at: Spot; anim?: Anim; down?: boolean };

export type BallKey = {
	t: number;
	state: "dead" | "held" | "xfer" | "air" | "loose";
	at: readonly [x: number, y: number, z: number];
	// How high above the straight line the flight to the next key rises
	peak?: number;
	carrier?: number;
};

export type Motion = {
	players: Key[][];
	ball: BallKey[];
	seconds: number;
};

export const RUN = 8.5;

// As far toward `to` as can be run in the time given
export const toward = (
	[x, z]: Spot,
	[tx, tz]: Spot,
	seconds: number,
	speed = RUN,
): Spot => {
	const far = Math.hypot(tx - x, tz - z);
	const share = far === 0 ? 0 : Math.min(1, (speed * seconds) / far);
	return [x + (tx - x) * share, z + (tz - z) * share];
};
