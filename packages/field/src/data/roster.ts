import type { PlayerInfo, Position, Team } from "../types.ts";
import {} from "../core/math.ts";
export const ACC: Record<Position, number> = {
	QB: 13,
	RB: 15.5,
	FB: 12.5,
	WR: 15.5,
	TE: 13.5,
	OL: 10,
	DE: 12.5,
	DT: 11,
	LB: 14,
	CB: 16,
	S: 15.5,
	K: 11,
	P: 11,
};

export const offUnit = (t: Team, fb: boolean): PlayerInfo[] => [
	t.off.QB,
	t.off.RB,
	t.off.WR1,
	t.off.WR2,
	fb ? t.off.FB : t.off.WR3,
	t.off.TE,
	t.off.LT,
	t.off.LG,
	t.off.C,
	t.off.RG,
	t.off.RT,
];
export const defUnit = (t: Team, nickel: boolean): PlayerInfo[] => [
	t.def.DE1,
	t.def.DT1,
	t.def.DT2,
	t.def.DE2,
	t.def.LB1,
	t.def.LB2,
	nickel ? t.def.NB : t.def.LB3,
	t.def.CB1,
	t.def.CB2,
	t.def.FS,
	t.def.SS,
];
