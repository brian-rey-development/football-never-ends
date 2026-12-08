import type {
	Point,
	XZ,
	TeamIndex,
	Anim,
	BallState,
	RouteName,
} from "./base.ts";
import type { FieldPlayer } from "./roster.ts";

/* ------- entity ------- */

/* Pre-snap target spot and stance */
interface Pre {
	x: number;
	z: number;
	face: number;
	stance: Anim;
}

/* Position relative to the ball at the snap, set for formation players only */
interface Rel {
	f: number; // forward
	l: number; // lateral
}

interface AiBase {
	delay?: number; // seconds to wait before acting
	free?: boolean; // rusher nobody is blocking
}

interface AiHold extends AiBase {
	type: "hold";
}

interface AiGoto extends AiBase {
	type: "goto";
	x: number;
	z: number;
	frac?: number; // fraction of top speed
	then?: Ai; // switches to this when arrived
	blockNear?: number; // also switches when an opponent comes within this range
}

interface AiRoute extends AiBase {
	type: "route";
	pts: XZ[];
	idx: number; // next waypoint
	cont: boolean;
	brk: number;
	sx: number; // start x
	sz: number; // start z
	name: RouteName;
	hx: number; // heading x
	hz: number; // heading z
	cover: Entity | null; // man defender covering this route
}

interface AiToBall extends AiBase {
	type: "toBall";
	x: number;
	z: number;
	hands?: boolean;
	at?: number; // play time of arrival
}

export interface AiMan extends AiBase {
	type: "man";
	target: Entity;
	shade?: number;
	lag?: number; // reaction delay at the route break
	closed?: boolean;
}

interface AiZone extends AiBase {
	type: "zone";
	x: number;
	z: number;
	deep: boolean;
}

interface AiRead extends AiBase {
	type: "read";
	t: number; // seconds left before pursuing
}

interface AiRush extends AiBase {
	type: "rush";
	target: Entity;
}

interface AiPursue extends AiBase {
	type: "pursue";
	k?: number; // pursuit angle factor, rolled on first use
	contain?: boolean;
}

interface AiCover extends AiBase {
	type: "cover";
	lane: number; // z lane
}

interface AiPassBlock extends AiBase {
	type: "passblock";
	target: Entity | null;
	protect: Entity;
}

export interface AiRunBlock extends AiBase {
	type: "runblock";
	target: Entity | null;
	dyn?: boolean; // re-pick target when it is lost
	aim?: Point; // hole or ball the block steers toward
}

export interface AiCarrier extends AiBase {
	type: "carrier";
	hole?: Point;
}

interface AiDrift extends AiBase {
	type: "drift";
	x: number;
	z: number;
}

export type Ai =
	| AiHold
	| AiGoto
	| AiRoute
	| AiToBall
	| AiMan
	| AiZone
	| AiRead
	| AiRush
	| AiPursue
	| AiCover
	| AiPassBlock
	| AiRunBlock
	| AiCarrier
	| AiDrift;

/* One of the 22 on-field players. ents[0..10] is team 0, ents[11..21] is team 1. */
export interface Entity {
	team: TeamIndex;
	slot: number; // 0..10 within the unit
	info: FieldPlayer | null; // null until setUnit runs
	x: number;
	z: number;
	vx: number;
	vz: number;
	dvx: number; // desired velocity
	dvz: number;
	face: number; // heading in radians
	maxSpd: number;
	acc: number;
	anim: Anim;
	animT: number; // seconds in the current anim
	down: boolean;
	stun: number;
	engagedBy: Entity | null; // blocker holding this defender
	engaging: Entity | null; // defender this blocker holds
	noEngT: number;
	tklCd: number; // tackle cooldown
	hasBall: boolean;
	ai: Ai | null;
	pre: Pre | null;
	faceTo: Point | null; // entity or ball to look at
	backpedal: boolean;
	slowT: number;
	dbl: boolean; // double teamed
	custom?: boolean; // scripted by the play, skipped by runAI
	faceAng?: number; // fixed facing, undefined means free
	celebrate?: boolean;
	spdMul?: number;
	rel?: Rel;
}

/* ------- ball ------- */

export type BallTransferCallback = () => void;

/* Hand-off or snap in flight, set while state is 'xfer' */
interface BallTransfer {
	x: number;
	y: number;
	z: number;
	to: Entity;
	T: number; // duration
	t: number; // elapsed
	cb: BallTransferCallback | null;
	arc: number;
}

export interface Ball {
	x: number;
	y: number;
	z: number;
	vx: number;
	vy: number;
	vz: number;
	state: BallState;
	carrier: Entity | null;
	air: number; // seconds in the air
	xf?: BallTransfer;
}
