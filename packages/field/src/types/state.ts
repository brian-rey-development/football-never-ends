import type { TeamIndex, Rng } from "./base.ts";
import type { FieldPlayer } from "./roster.ts";
import type { Entity, Ball } from "./entity.ts";
import type { Play } from "./play.ts";
import type { GameEvent } from "./events.ts";
import type { ReplayFrame } from "./records.ts";

/* Everything one snap reads or writes. It is built fresh for every snap. */
export interface GameState {
	rng: Rng;
	units: [readonly FieldPlayer[], readonly FieldPlayer[]]; // slot order
	ents: Entity[];
	ball: Ball;
	dir: [number, number]; // each team's attack direction in x
	poss: TeamIndex;
	spot: number; // line of scrimmage x
	ballZ: number;
	down: number;
	ltg: number; // line to gain x
	events: GameEvent[];
	rec: ReplayFrame[];
	recAcc: number;
	play: Play;
	playNo: number;
	forceCut?: boolean;
}
