import type {
	XZ,
	Anim,
	BallState,
	PlaybookId,
	DCallId,
	ScoutCoverage,
} from "./base.ts";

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

/* Running tally in one scouting bucket */
interface ScoutStat {
	name?: string;
	n: number;
	yds: number;
	ok: number; // successful plays
	td: number;
	to: number;
	sack: number;
	att: number;
	cmp: number;
	big: number; // gains of 15 or more
}

type ScoutTable = Record<string, ScoutStat>;

interface ScoutOffPlay {
	id: PlaybookId;
	name: string;
	kind: "run" | "pass";
	y: number;
	ok: boolean;
	td: boolean;
	to: boolean;
	sack: boolean;
	inc: boolean;
	down: number;
	toGo: number;
	dc: string;
	cov: ScoutCoverage;
}

interface ScoutDefPlay {
	id: DCallId;
	name: string;
	kind: "run" | "pass";
	y: number;
	ok: boolean;
	td: boolean;
	to: boolean;
	sack: boolean;
}

/* Tendencies for one team, built by newSC. Keys are play ids, kinds, coverage mixes and situations. */
export interface Scout {
	plays: ScoutTable;
	calls: ScoutTable;
	kind: ScoutTable;
	vs: ScoutTable;
	mix: ScoutTable;
	vsCov: ScoutTable;
	sit: ScoutTable;
	seq: ScoutOffPlay[];
	dseq: ScoutDefPlay[];
}
