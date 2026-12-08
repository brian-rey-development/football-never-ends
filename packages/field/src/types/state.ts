import type { TeamIndex, Rng, Phase } from "./base.ts";
import type { TeamStats, Team } from "./roster.ts";
import type { DCall, OffCall } from "./playbook.ts";
import type { Entity, Ball } from "./entity.ts";
import type { Play } from "./play.ts";
import type { Next, Need, Drive, LogEntry } from "./match.ts";
import type { GameEvent } from "./events.ts";
import type { ReplayFrame, Scout } from "./records.ts";

/* ------- game state ------- */

/* Every field the Game constructor or any method assigns on the game object */
export interface GameState {
	rng: Rng;
	teams: [Team, Team];
	qlen: number;
	user: number | null;
	ents: Entity[];
	score: [number, number];
	line: [number[], number[]]; // points per quarter, 5 slots each
	qtr: number; // 1..4, 5 is overtime
	clock: number; // seconds left in the quarter
	dir: [number, number]; // each team's attack direction in x
	ball: Ball;
	log: LogEntry[];
	events: GameEvent[];
	ts: [TeamStats, TeamStats];
	scout: [Scout, Scout];
	phase: Phase;
	t: number; // seconds in the current phase
	playNo: number;
	elapsed: number; // total game seconds used
	drive: Drive | null;
	rec: ReplayFrame[];
	recAcc: number;
	need: Need | null;
	openKick: number; // team that kicked off the game
	next: Next;
	poss: TeamIndex;
	spot: number; // line of scrimmage x
	ballZ: number;
	down: number;
	ltg: number; // line to gain x
	lastText: string;
	final: boolean;
	showLines: boolean;
	play: Play;
	preSet: number; // seconds the formation has been set
	scored: boolean; // set at the start of each beginPlay
	hudSet: number; // assigned in beginPlay for scrimmage downs, not in the constructor
	hudMin: number; // same as hudSet
	offCall?: OffCall; // assigned in beginPlay once a scrimmage down is called
	defCall?: DCall; // same as offCall
	runoff?: boolean;
	forceCut?: boolean;
}
