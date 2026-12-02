import type { PrimaryPosition } from "@fne/football";

export type PlanPosition = PrimaryPosition;

// Players a program carries at each position
export const POSITION_PLAN: Record<PlanPosition, number> = {
	QB: 3,
	RB: 4,
	WR: 8,
	TE: 3,
	OL: 10,
	DL: 9,
	LB: 7,
	CB: 5,
	S: 4,
	K: 1,
	P: 1,
};

export const PLAN_POSITIONS = Object.keys(POSITION_PLAN) as PlanPosition[];

export const ROSTER_SIZE = 55;

export const isPlanPosition = (pos: string): pos is PlanPosition =>
	pos in POSITION_PLAN;
