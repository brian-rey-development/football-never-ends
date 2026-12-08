import type {
	XZ,
	FwdLat,
	FormId,
	RouteName,
	RouteKey,
	PlaybookId,
	PlaybookGroup,
	PassDepth,
	RunKind,
	DCallId,
	Coverage,
	Shell,
	SpecialCall,
} from "./base.ts";

/* ------- play definitions ------- */

/* [route, depth, side]. depth defaults to 0, side is +-1 and is multiplied by the mirror flag. */
type RouteSpec = [name: RouteName, depth?: number, side?: number];

export interface RouteRel {
	pts: FwdLat[]; // waypoints relative to the ball
	cont: boolean; // keep running along the last heading after the final point
	brk: number; // index of the waypoint where the receiver breaks
}

export interface Formation {
	gun: boolean; // shotgun
	fb: boolean; // fullback on the field
	split?: boolean; // tight end lined up away from the line
	empty?: boolean; // running back split out as a receiver
	p: FwdLat[]; // 11 slots: QB RB X Z S/FB TE LT LG C RG RT
}

export type FormsTable = Record<FormId, Formation>;
export type FormNames = Record<FormId, string>;

export interface RunSpec {
	k: RunKind;
	s: number; // side, +1 or -1
	sh?: number; // shed base override
	toss?: boolean;
	draw?: boolean;
}

export type RouteSet = Partial<Record<RouteKey, RouteSpec>>;

export interface RunPlayDef<Id extends string = PlaybookId> {
	id: Id;
	name: string;
	grp: PlaybookGroup;
	form: FormId;
	kind: "run";
	run: RunSpec;
	rare?: boolean; // excluded from random group picks
	tk?: number; // tackle probability modifier
}

export interface PassPlayDef<Id extends string = PlaybookId> {
	id: Id;
	name: string;
	grp: PlaybookGroup;
	form: FormId;
	kind: "pass";
	depth: PassDepth;
	routes: RouteSet;
	pa?: boolean; // play action
	rare?: boolean;
	tk?: number;
}

export type PlaybookEntry = RunPlayDef | PassPlayDef;
export type Playbook = PlaybookEntry[];

export interface DCall<Id extends string = DCallId> {
	id: Id;
	name: string;
	cover: Coverage;
	blitz: number[]; // defender slots that rush
	shell: Shell;
	press?: boolean;
}
export type DCalls = DCall[];

/* A resolved offensive call. mir mirrors the play left to right. */
export type OffCall =
	| { type: "play"; play: PlaybookEntry; mir: 1 | -1 }
	| { type: SpecialCall };

/* ------- play art (pre-snap diagrams drawn by the view) ------- */

export interface PlayArt {
	k: "rb" | "route" | "run";
	slot: number; // offensive slot
	pts: XZ[]; // world waypoints
}

export interface ZoneArt {
	k: "zone";
	slot: number;
	from: XZ;
	x: number;
	z: number;
	deep: boolean;
	rx: number; // zone half width
	rz: number; // zone half depth
}

export interface ManArt {
	k: "man";
	slot: number;
	from: XZ;
	tgt: number; // offensive slot being covered
}

export interface RushArt {
	k: "rush";
	slot: number;
	from: XZ;
	blitz: boolean;
	to: XZ;
}

export type DefArt = ZoneArt | ManArt | RushArt;
