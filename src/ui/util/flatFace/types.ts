import type { OutfitterMark } from "./outfitters.ts";

export type Rgb = [number, number, number];
export type Poly = readonly [Point, ...Point[]];
export type Frame = {
	y: (y: number) => number;
	neck: number;
	chin: number;
	collar: number;
};

export type Channel = 0 | 1 | 2;
export type Point = [number, number];
export type Weighted<T> = readonly (readonly [T, number])[];
export type Ctx = CanvasRenderingContext2D;
export type Side = -1 | 1;
export type Range = readonly [number, number];
export type TeamColors = [string, string, string];

export type PopulationGroup = "black" | "white" | "brown" | "asian";
export type PersonRole = "player" | "gm" | "coach" | "owner";
export type PersonSex = "male" | "female";
export type CoachApparel = "hoodie" | "zip" | "polo" | "tee";
export type BuildName = "skill" | "big" | "line" | "office" | "coach";
export type ShapeName =
	| "oval"
	| "square"
	| "round"
	| "long"
	| "heart"
	| "block"
	| "pear"
	| "narrow";
export type HairColor =
	| "black"
	| "darkBrown"
	| "brown"
	| "lightBrown"
	| "blond"
	| "red";
export type EyeColor =
	| "darkBrown"
	| "brown"
	| "hazel"
	| "green"
	| "blue"
	| "grey";
export type BeardKind =
	| "none"
	| "shadow"
	| "stubble"
	| "full"
	| "goatee"
	| "chinstrap"
	| "mustache"
	| "soul";
export type HairStyle =
	| "bald"
	| "shaved"
	| "buzz"
	| "fade"
	| "crew"
	| "crop"
	| "sidePart"
	| "curls"
	| "afro"
	| "highTop"
	| "twists"
	| "horseshoe"
	| "waves"
	| "cornrows"
	| "dreads"
	| "slickBack"
	| "quiff"
	| "long"
	| "bob"
	| "lob"
	| "longStraight"
	| "longWavy"
	| "curlyLong"
	| "braids"
	| "ponytail"
	| "bun"
	| "pixie";
export type MoodName = "grin" | "smile" | "smirk" | "calm";

export type FaceMood = {
	smile: number;
	open: number;
	smirk: -1 | 0 | 1;
	browLift: number;
};

type Glasses = { frame: Rgb; round: boolean; thick: number };

type Apparel = {
	readonly kind: CoachApparel;
	// A grey or white garment with the team colors only on its marks
	readonly neutral: boolean;
	readonly neutralIndex: number;
	readonly cap: boolean;
	readonly buttons: 2 | 3;
};

export type Coach = Person & {
	readonly apparel: Apparel;
	readonly logo?: HTMLImageElement;
};

export type PersonInput = {
	seed: number;
	role?: PersonRole;
	sex?: PersonSex;
	age?: number;
	group?: PopulationGroup;
	// 0 is the lightest skin of the group and 1 the darkest
	tone?: number;
	hair?: Rgb;
	team?: TeamColors;
	number?: string;
	// Printed on a head coach's chest, up to four letters or digits
	teamAbbrev?: string;
};

export type Person = Readonly<FaceMood> & {
	readonly seed: number;
	readonly role: PersonRole;
	readonly age: number;
	readonly group: PopulationGroup;
	readonly fat: number;
	readonly hw: number;
	readonly tone: number;
	readonly skin: Rgb;
	readonly style: HairStyle;
	readonly beard: BeardKind;
	readonly hairBase: Rgb;
	readonly grey: number;
	readonly hair: Rgb;
	readonly browColor: Rgb;
	readonly iris: Rgb;
	readonly temple: number;
	readonly jaw: number;
	readonly chinW: number;
	readonly jawY: number;
	readonly yT: number;
	readonly yC: number;
	readonly yN: number;
	readonly mouthGap: number;
	readonly eyeDx: number;
	readonly eyeW: number;
	readonly eyeUp: number;
	readonly eyeLow: number;
	readonly eyeTilt: number;
	readonly monolid: boolean;
	readonly crease: number;
	readonly browY: number;
	readonly browThick: number;
	readonly browArch: number;
	readonly browTilt: number;
	readonly browLen: number;
	readonly browGap: number;
	readonly noseW: number;
	readonly bridge: number;
	readonly noseTip: number;
	readonly mouthW: number;
	readonly upper: number;
	readonly lower: number;
	readonly corner: number;
	readonly earOut: number;
	readonly earSize: number;
	readonly neckW: number;
	readonly hairline: number;
	readonly recede: number;
	readonly beardLen: number;
	readonly team: [Rgb, Rgb, Rgb];
	readonly stripes: boolean;
	readonly number: string | undefined;
	readonly suit: Rgb;
	readonly shirt: Rgb;
	readonly tieStripe: boolean;
	readonly strandSeed: number;
	readonly tiltHead: number;
	readonly browSkew: number;
	readonly glasses: Glasses | null;
	readonly headband: Rgb | null;
	readonly freckles: boolean;
	readonly mole: Point | null;
	readonly underStubble: boolean;
	readonly female?: boolean;
	readonly fringe?: boolean;
	readonly earring?: Rgb | null;
	// Head coaches only
	readonly apparel?: Apparel;
	readonly abbrev?: string;
	// Owners only
	readonly tie?: Rgb;
	readonly tieAccent?: Rgb;
	readonly openCollar?: boolean;
};

// Where a jersey's parts sit, in its sprite's pixels. The cuff runs from the sleeve's outer corner up to the armpit, and the torso band is plain cloth above the hem.
export type KitGeometry = {
	axisX: number;
	openingTop: number;
	openingHalf: number;
	numberTop: number;
	numberHeight: number;
	torsoTop: number;
	torsoBottom: number;
	arm: { outer: number; inner: number; cuffOuterY: number; cuffInnerY: number };
};

// A college jersey's maker mark and team logo, at spots in the geometry's pixels measured from the center line
export type KitMarks = {
	outfitter: OutfitterMark;
	logo?: HTMLImageElement;
	// The share of the mark's own size it is printed at
	brandAt: { x: number; y: number; scale: number };
	logoAt: { x: number; y: number; size: number };
	// The conference logo, printed in one color, fitted inside its box
	conference?: HTMLImageElement;
	conferenceAt: { x: number; y: number; width: number; height: number };
};

// A real jersey cut from a sprite, which replaces the drawn one and adds arms below its sleeves
export type Kit = {
	image: HTMLImageElement;
	cell: [number, number, number, number];
	// Sprite pixels per geometry pixel, so a sharper sprite keeps the same measurements
	resolution: number;
	geometry: KitGeometry;
	numberFill: string;
	numberOutline: string;
	marks?: KitMarks;
};

export type Palette = {
	base: Rgb;
	shadow: Rgb;
	cast: Rgb;
	deep: Rgb;
	line: Rgb;
	light: Rgb;
	lip: Rgb;
	hairLight: Rgb;
	hairDark: Rgb;
};
