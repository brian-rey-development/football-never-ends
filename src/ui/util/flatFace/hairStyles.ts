import type { HairStyle } from "./types.ts";

export type HairKind =
	| "none"
	| "stipple"
	| "short"
	| "forward"
	| "swept"
	| "curl"
	| "twist"
	| "wave"
	| "rows"
	| "back"
	| "long";

export type HairSpec = {
	top: number;
	side: number;
	dense: number;
	kind: HairKind;
	blur?: number;
	fade?: number;
	flat?: number;
	bumpy?: number;
	crown?: number;
	back?: number;
	curtain?: number;
	wavy?: number;
	tail?: number;
	bun?: number;
};

// top and side are hair thickness beyond the skull, dense is coverage, kind picks the texture
export const STYLES: Record<HairStyle, HairSpec> = {
	bald: { top: 0, side: 0, dense: 0, kind: "none" },
	shaved: { top: 0.8, side: 0.5, dense: 0.3, kind: "stipple", blur: 5 },
	buzz: { top: 2.5, side: 1.5, dense: 0.82, kind: "stipple", blur: 3.5 },
	fade: { top: 8, side: 1.5, dense: 0.95, kind: "short", fade: 1, blur: 2 },
	crew: { top: 10, side: 3.5, dense: 1, kind: "short", blur: 1.6 },
	crop: { top: 17, side: 5, dense: 1, kind: "forward", blur: 1.4 },
	sidePart: { top: 19, side: 7, dense: 1, kind: "swept", blur: 1.4 },
	curls: { top: 13, side: 7, dense: 1, kind: "curl", bumpy: 2.2, blur: 1.6 },
	afro: { top: 34, side: 25, dense: 1, kind: "curl", bumpy: 4, blur: 1.8 },
	highTop: {
		top: 34,
		side: 1.5,
		dense: 1,
		kind: "curl",
		fade: 1,
		flat: 1,
		blur: 1.6,
	},
	twists: {
		top: 18,
		side: 4,
		dense: 1,
		kind: "twist",
		fade: 0.6,
		bumpy: 3,
		blur: 1.4,
	},
	horseshoe: {
		top: 0,
		side: 4,
		dense: 0.9,
		kind: "short",
		crown: 1,
		blur: 2.2,
	},
	waves: { top: 3.5, side: 2, dense: 0.95, kind: "wave", fade: 0.5, blur: 2.6 },
	cornrows: { top: 4.5, side: 2, dense: 0.95, kind: "rows", blur: 2 },
	dreads: {
		top: 15,
		side: 9,
		dense: 1,
		kind: "twist",
		bumpy: 3,
		back: 95,
		blur: 1.6,
	},
	slickBack: { top: 13, side: 4.5, dense: 1, kind: "back", blur: 1.4 },
	quiff: { top: 27, side: 2.5, dense: 1, kind: "back", fade: 0.75, blur: 1.5 },
	long: { top: 10, side: 10, dense: 1, kind: "long", back: 70, blur: 1.5 },
	bob: { top: 12, side: 12, dense: 1, kind: "long", back: 8, curtain: 1 },
	lob: { top: 11, side: 11, dense: 1, kind: "long", back: 48, curtain: 1 },
	longStraight: {
		top: 10,
		side: 10,
		dense: 1,
		kind: "long",
		back: 125,
		curtain: 1,
	},
	longWavy: {
		top: 13,
		side: 13,
		dense: 1,
		kind: "long",
		back: 115,
		curtain: 1,
		wavy: 1,
	},
	curlyLong: {
		top: 22,
		side: 21,
		dense: 1,
		kind: "curl",
		bumpy: 4,
		back: 42,
		curtain: 1,
		wavy: 1,
	},
	braids: {
		top: 10,
		side: 8,
		dense: 1,
		kind: "twist",
		bumpy: 3,
		back: 120,
		curtain: 1,
	},
	ponytail: { top: 6, side: 2.5, dense: 1, kind: "back", tail: 1 },
	bun: { top: 6, side: 2.5, dense: 1, kind: "back", bun: 1 },
	pixie: { top: 16, side: 6, dense: 1, kind: "swept" },
};

export const YOUNG_STYLES: readonly HairStyle[] = [
	"highTop",
	"afro",
	"twists",
	"curls",
	"dreads",
	"cornrows",
	"long",
	"quiff",
];
