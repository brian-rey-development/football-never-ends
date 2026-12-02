import type { Range } from "@fne/kernel";
import type { RosterInjury } from "./roster.ts";

export type WatchStatus =
	| "team"
	| "freeAgent"
	| "prospect"
	| "college"
	| "retired";

// Where a player still in college plays, and whether a pro team may scout him yet
export type WatchedCollege = {
	abbrev: string;
	name: string;
	classLabel: string;
	eligible: boolean;
};

export type WatchedPlayer = {
	pid: number;
	name: string;
	pos: string;
	age: number;
	tid: number;
	status: WatchStatus;
	draftYear: number;
	ovr: Range;
	pot: Range | undefined;
	injury: RosterInjury | undefined;
	list: number;
	lastSeason: number | undefined;
	gp: number;
	av: number;
	amount: number | undefined;
	exp: number | undefined;
	note: string | undefined;
	college?: WatchedCollege;
	// The league's average starter at his position, which names his role
	starterOvr: number | undefined;
};
