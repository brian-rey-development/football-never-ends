import type { OutfitterMark } from "./outfitters.ts";

export type Rgb = [number, number, number];
export type PopulationGroup = "black" | "white" | "brown" | "asian";
export type PersonRole = "player" | "gm" | "coach" | "owner";
export type CoachApparel = "hoodie" | "zip" | "polo" | "tee";
export type PersonSex = "male" | "female";

export type PersonInput = {
	seed: number;
	role?: PersonRole;
	sex?: PersonSex;
	age?: number;
	group?: PopulationGroup;
	// 0 is the lightest skin of the group and 1 the darkest
	tone?: number;
	hair?: Rgb;
	team?: [string, string, string];
	number?: string;
	// Printed on a head coach's chest, up to four letters or digits
	teamAbbrev?: string;
};

export type Person = {
	readonly seed: number;
	readonly role: PersonRole;
	readonly age: number;
	readonly group: PopulationGroup;
	readonly style: string;
	readonly beard: string;
	readonly skin: Rgb;
	readonly hair: Rgb;
	readonly hw: number;
	readonly female?: boolean;
	// Head coaches only
	readonly apparel?: {
		readonly kind: CoachApparel;
		// A grey or white garment with the team colors only on its marks
		readonly neutral: boolean;
		readonly cap: boolean;
	};
	readonly abbrev?: string;
	// Owners only
	readonly tie?: Rgb;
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

export const makePerson: (input: PersonInput) => Person;
export const drawPortrait: (
	canvas: HTMLCanvasElement,
	person: Person,
	kit?: Kit,
	// A head coach's team logo, drawn on the chest in place of the letters
	logo?: HTMLImageElement,
) => void;
export const hexToRgb: (hex: string) => Rgb;
