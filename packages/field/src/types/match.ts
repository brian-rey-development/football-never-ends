import type { TeamIndex, LogFlag } from "./base.ts";
import type { DCall, OffCall } from "./playbook.ts";

/* ------- game level shapes ------- */

type NextKickoff = { kind: "kickoff"; team: TeamIndex; from: number };
type NextPat = { kind: "pat"; team: TeamIndex };
type NextScrim = { kind: "scrim" };
export type Next = NextKickoff | NextPat | NextScrim;

interface NeedOff {
	side: "off";
	suggest: OffCall;
	picks: OffCall[];
	t: number; // seconds left to choose
	max: number;
}

interface NeedDef {
	side: "def";
	suggest: DCall;
	picks: DCall[];
	t: number;
	max: number;
}

/* Play call prompt the UI answers through Game.choose */
export type Need = NeedOff | NeedDef;

export interface Drive {
	team: TeamIndex;
	plays: number;
	start: number; // yards from the goal when it began
	t0: number; // elapsed seconds at the start
}

export interface LogEntry {
	q: number; // quarter, 5 is overtime
	clock: string;
	team: TeamIndex;
	sit: string;
	call: string;
	dcall: string;
	text: string;
	flag: LogFlag;
	score: number[]; // [team 0, team 1] at that moment
}
