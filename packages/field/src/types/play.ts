import type {
	Point,
	TeamIndex,
	PlayKind,
	PlaybookId,
	RunKind,
	DCallId,
	Shell,
	PlayEnd,
	BigPlay,
} from "./base.ts";
import type { PlayArt, DefArt } from "./playbook.ts";
import type { Entity } from "./entity.ts";

/* ------- play ------- */

export type PassMiss =
	| "throwaway"
	| "outOfReach"
	| "overthrown"
	| "offTarget"
	| "brokenUp"
	| "held"
	| "dropped";

/* Outcome handed to Play.finish. Only the fields relevant to the kind are set. */
export interface PlayResult {
	end?: PlayEnd;
	x?: number;
	z?: number;
	carrier?: Entity;
	tackler?: Entity;
}

/* Quarterback read: a chosen receiver or a throw away (r is null) */
export interface ThrowChoice {
	r: Entity | null;
	T: number; // flight time
	tp: Point; // throw target point
	sep?: number; // separation from the nearest defender
	s?: number; // read score
	pressured?: boolean; // legacy release() reads this off the choice, so it is always undefined
}

export interface ScoredThrow extends ThrowChoice {
	r: Entity;
	sep: number;
	s: number;
}

interface PendingThrow {
	at: number; // play time of release
	c: ThrowChoice;
	pressured: boolean;
}

interface PassInterference {
	x: number;
	z: number;
	by: Entity;
}

type PlaySnapHook = () => void;
type PlayUpdateHook = (dt: number) => void;
type PlayFinishHook = (res: PlayResult) => void;

/* Every field any play kind sets, at creation or later. Optional means some kind never sets it.
   Use ScrimPlay or LivePlay below to get the hooks and scrimmage fields as required. */
export interface Play {
	kind: PlayKind;
	off: TeamIndex; // team with the ball (kicking team for kickoffs)
	def: TeamIndex;
	d: number; // offense direction, +1 or -1
	t: number; // seconds since the snap
	over: boolean;
	clockOn: boolean;
	unitsChanged: boolean;
	ballPos: { x: number; z: number; y?: number };
	recv: Entity[];

	los?: number; // line of scrimmage x, not on kickoff
	bz?: number; // ball z, only huddle, run, pass, kneel
	down?: number; // not on kickoff, punt, fg
	toGo?: number; // not on kickoff, punt, fg
	qb?: Entity; // run, pass, kneel
	hurry?: boolean; // huddle only

	snap?: PlaySnapHook; // absent on the huddle stub
	update?: PlayUpdateHook; // absent on the huddle stub
	finish?: PlayFinishHook; // absent on the huddle stub

	callName?: string;
	form?: string; // formation display name
	dname?: string; // defensive call name
	playId?: PlaybookId;
	dcId?: DCallId;
	dcBlitz?: number; // number of blitzers
	dcMan?: boolean;
	shell?: Shell;
	press?: boolean;
	art?: PlayArt[]; // offensive diagram
	dart?: DefArt[]; // defensive diagram

	kneel?: boolean; // kneel-down, kind is 'run'
	pat?: boolean; // extra point, kind is 'fg'
	dist?: number; // field goal distance in yards
	runKind?: RunKind | "kneel";
	runSide?: number;
	draw?: boolean;
	handed?: boolean;
	mesh?: Point; // handoff meeting point
	xferring?: boolean;

	engF?: number; // speed factor for a blocked defender
	shedBase?: number;
	tklMod?: number;
	rushBase?: number;
	rushRamp?: number;
	blitzK?: number;
	hotP?: number;
	zone?: boolean; // zone coverage called
	pa?: boolean;
	setT?: number; // time the quarterback finishes his drop
	readT?: number; // time he starts reading
	nextRead?: number;
	hot?: boolean;
	presSeen?: boolean;
	scramble?: boolean;
	pending?: PendingThrow | null;
	thrown?: boolean;
	target?: Entity | null; // intended receiver, null on a throw away
	land?: Point | null; // ball landing spot, null after a kick is caught
	arrive?: number; // play time the ball lands
	airYds?: number;
	att?: boolean; // pass attempt counted
	resolved?: boolean;
	caught?: boolean;
	catchX?: number;
	turnover?: boolean;
	intBy?: Entity;
	intAt?: number;
	miss?: PassMiss; // why a pass fell incomplete
	releasedAt?: number; // play time the pass left the hand
	scrambleAt?: number;
	cover?: Entity; // defender closest to the landing spot
	sheds?: { blocker: Entity; at: number }[];
	dead?: number; // countdown after an incomplete pass
	dpi?: PassInterference;
	broken?: number; // broken tackles

	kicked?: boolean;
	caughtK?: boolean;
	tb?: boolean; // kick will be a touchback
	deadT?: number; // countdown before a kick play ends
	endAs?: PlayResult;
	endT?: number;
	gross?: number; // punt gross yards
	good?: boolean; // kick is good

	noTackle?: boolean;
	big?: BigPlay;
	first?: boolean; // gained a first down
	flagged?: boolean;
	tdTeam?: TeamIndex;
	postDur?: number;
	res?: PlayResult;
	replayed?: boolean; // set by the view
}

/* Every live play has hooks. The huddle stub does not. */
export interface LivePlay extends Play {
	snap: PlaySnapHook;
	update: PlayUpdateHook;
	finish: PlayFinishHook;
}

/* Run, pass and kneel plays (kind 'run' or 'pass') */
export interface ScrimPlay extends LivePlay {
	kind: "run" | "pass";
	los: number;
	bz: number;
	down: number;
	toGo: number;
	qb: Entity;
	callName: string;
	form: string;
	dname: string;
}
