/* ------- primitives ------- */

export interface Point {
	x: number;
	z: number;
}

/* World position [x, z] */
export type XZ = [number, number];

/* Position relative to the ball [forward, lateral], forward is toward the defense */
export type FwdLat = [number, number];

/* 0 (home) or 1 (away). Kept as number because the legacy code indexes with loop counters. */
export type TeamIndex = number;

/* ------- RNG ------- */

export interface Rng {
	f: () => number;
	range: (a: number, b: number) => number;
	chance: (p: number) => boolean;
	pick: <T>(arr: T[]) => T;
	gauss: () => number;
}

/* ------- closed string sets ------- */

export type Phase = "pre" | "huddle" | "live" | "post" | "final";

export type PlayKind = "huddle" | "run" | "pass" | "kickoff" | "punt" | "fg";

export type Anim =
	| "auto"
	| "huddle"
	| "ready"
	| "stanceGun"
	| "stanceQB"
	| "stance2"
	| "stance3"
	| "block"
	| "catch"
	| "throw"
	| "down"
	| "dive"
	| "kneel"
	| "kick"
	| "celebrate"
	| "hold"
	| "signal"; // 'signal' is set only by the view, on referees

export type BallState = "dead" | "held" | "xfer" | "air" | "loose";

export type Position =
	| "QB"
	| "RB"
	| "FB"
	| "WR"
	| "TE"
	| "OL"
	| "DE"
	| "DT"
	| "LB"
	| "CB"
	| "S"
	| "K"
	| "P";

export type FormId =
	| "single"
	| "gun"
	| "trips"
	| "iform"
	| "pistol"
	| "spread"
	| "bunch"
	| "empty";

export type RouteName =
	| "hitch"
	| "curl"
	| "slant"
	| "out"
	| "in"
	| "go"
	| "post"
	| "corner"
	| "drag"
	| "comeback"
	| "seam"
	| "flat"
	| "check"
	| "wheel"
	| "angle"
	| "whip"
	| "sluggo"
	| "over"
	| "fade";

/* Route slots: X and Z wide receivers, S slot, Y tight end, H running back, F fullback in the S slot */
export type RouteKey = "X" | "Z" | "S" | "Y" | "H" | "F";

/* The frozen PLAYBOOK. Every later play names itself in data/concepts.ts. */
type LegacyPlayId =
	| "iz"
	| "iso"
	| "power"
	| "otk"
	| "stretch"
	| "toss"
	| "draw"
	| "sneak"
	| "slants"
	| "stick"
	| "hitches"
	| "mesh"
	| "curlflat"
	| "dagger"
	| "smash"
	| "flood"
	| "ycross"
	| "levels"
	| "pacross"
	| "pashot"
	| "verts"
	| "mills"
	| "sail"
	| "hailmary";

type ConceptPlayId =
	| "duo"
	| "trap"
	| "counter"
	| "gpower"
	| "pzone"
	| "ppower"
	| "pstretch"
	| "wzone"
	| "crack"
	| "szone"
	| "sdraw"
	| "bsweep"
	| "sweep"
	| "dslant"
	| "qouts"
	| "spacing"
	| "snag"
	| "fadeout"
	| "whips"
	| "emesh"
	| "estick"
	| "drive"
	| "shallow"
	| "scissors"
	| "ddig"
	| "texas"
	| "spot"
	| "allcurl"
	| "ycorner"
	| "sluggo"
	| "deepover"
	| "paflood"
	| "paleak"
	| "payankee"
	| "paseams"
	| "paover"
	| "switch"
	| "postwheel"
	| "dpost"
	| "slotfade"
	| "bsail"
	| "everts";

export type PlaybookId = LegacyPlayId | ConceptPlayId;

export type PlaybookGroup =
	| "Run"
	| "Quick pass"
	| "Dropback"
	| "Play action"
	| "Deep";

export type PassDepth = "quick" | "mid" | "deep";

export type RunKind = "inside" | "tackle" | "outside" | "sneak";

type CoreDCallId = "c3" | "c1" | "c2" | "c4" | "mike" | "fire" | "zero";
type PressureCallId =
	| "c3press"
	| "c4press"
	| "will"
	| "sfire"
	| "tblitz"
	| "qblitz";

export type DCallId = CoreDCallId | PressureCallId;

export type OffSchemeId =
	| "wideZone"
	| "westCoast"
	| "spread"
	| "power"
	| "vertical"
	| "pro";
export type DefSchemeId = "singleHigh" | "twoHigh" | "manPress" | "pressure";

/* A team's identity as a coaching staff. Without one a team calls the base playbook. */
export interface Scheme {
	off: OffSchemeId;
	def: DefSchemeId;
	favorites?: PlaybookId[];
}

export interface OffScheme {
	label: string;
	pass: number; // chance to turn a run into a pass, or when negative a pass into a run
	playAction: number;
	plays: PlaybookId[];
}

export interface DefScheme {
	label: string;
	lean: number; // chance to call a favorite whatever the situation suggested
	favorites: DCallId[];
	extras: DCallId[];
}

export type Coverage = "c3" | "man" | "c2" | "c4" | "man0";

/* Safety shell, 0 is no deep safety, 1 is one high, 2 is two high */
export type Shell = 0 | 1 | 2;

export type SpecialCall = "punt" | "fg" | "kneel";

/* How a play ended. fg plays finish with an empty result, so PlayResult.end is optional. */
export type PlayEnd =
	| "oob"
	| "td"
	| "tackle"
	| "inc"
	| "touchback"
	| "faircatch"
	| "downed";

export type BigPlay = "td" | "int" | "sack" | "long" | "fg";

/* Marker on log entries: '' none, 'flag' penalty, 'to' turnover, 'td' touchdown, 'sc' other score */
export type LogFlag = "" | "flag" | "to" | "td" | "sc";

export type StarCat = "def" | "pass" | "rec" | "rush";

export type ScoutCoverage = "blitz" | "man" | "zone";
