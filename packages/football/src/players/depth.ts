import type { Range } from "@fne/kernel";
import type { RosterInjury, RosterSide, RosterStatColumn } from "./roster.ts";

export type DepthPlayer = {
	pid: number;
	name: string;
	pos: string;
	age: number;
	injury: RosterInjury | undefined;
	ability: Range;
	ratings: Record<string, Range>;
	gp: number;
	gs: number;
	stats: Record<string, number>;
};

export type LineupSlot = {
	pos: string;
	slot: string;
	side: RosterSide;
	pid: number | undefined;
	name: string;
	listedPos: string;
	injured: boolean;
	ability: Range | undefined;
	reference: number | undefined;
};

export type FootballDepth = {
	pos: string;
	starters: number;
	players: DepthPlayer[];
	slotOvrs: (number | undefined)[];
	ratingKeys: string[];
	ratingRefs: Record<string, number>;
	statColumns: RosterStatColumn[];
	lineup: LineupSlot[];
};
