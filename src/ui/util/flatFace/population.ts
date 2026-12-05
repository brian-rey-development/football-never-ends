import { mix } from "./color.ts";
import type {
	BeardKind,
	BuildName,
	EyeColor,
	HairColor,
	HairStyle,
	PersonRole,
	PopulationGroup,
	Range,
	Rgb,
	ShapeName,
	TeamColors,
	Weighted,
} from "./types.ts";

type SkinStop = readonly [number, Rgb];

const SKIN_STOPS: readonly [SkinStop, ...SkinStop[]] = [
	[0.0, [244, 211, 190]],
	[0.22, [229, 186, 154]],
	[0.45, [203, 153, 116]],
	[0.65, [160, 110, 78]],
	[0.82, [116, 77, 54]],
	[1.0, [74, 49, 37]],
];

export const skinColor = (t: number): Rgb => {
	let [t0, c0] = SKIN_STOPS[0];
	for (const [t1, c1] of SKIN_STOPS.slice(1)) {
		if (t <= t1) {
			return mix(c0, c1, (t - t0) / (t1 - t0));
		}
		[t0, c0] = [t1, c1];
	}
	return c0;
};

export const HAIR_COLORS: Record<HairColor, Rgb> = {
	black: [24, 20, 19],
	darkBrown: [48, 33, 25],
	brown: [82, 56, 38],
	lightBrown: [122, 90, 58],
	blond: [186, 152, 96],
	red: [140, 66, 36],
};

export const EYE_COLORS: Record<EyeColor, Rgb> = {
	darkBrown: [52, 32, 20],
	brown: [92, 58, 32],
	hazel: [122, 98, 52],
	green: [84, 114, 76],
	blue: [84, 124, 164],
	grey: [116, 132, 142],
};

export const GROUP_MIX: Weighted<PopulationGroup> = [
	["black", 56],
	["white", 27],
	["brown", 13],
	["asian", 4],
];

export const GM_MIX: Weighted<PopulationGroup> = [
	["white", 55],
	["black", 28],
	["brown", 12],
	["asian", 5],
];

type GroupSpec = {
	tone: Range;
	nose: Range;
	upper: Range;
	lower: Range;
	mouth: Range;
	tilt: Range;
	monolid: number;
	brow: Range;
	hair: Weighted<HairColor>;
	eyes: Weighted<EyeColor>;
	styles: Weighted<HairStyle>;
	beards: Weighted<BeardKind>;
};

export const GROUPS: Record<PopulationGroup, GroupSpec> = {
	black: {
		tone: [0.6, 1],
		nose: [20, 25],
		upper: [6, 8.5],
		lower: [9, 12],
		mouth: [29, 34],
		tilt: [0, 2.5],
		monolid: 0,
		brow: [7, 10],
		hair: [
			["black", 9],
			["darkBrown", 1],
		],
		eyes: [
			["darkBrown", 7],
			["brown", 2],
		],
		styles: [
			["shaved", 2],
			["buzz", 4],
			["fade", 5],
			["highTop", 1],
			["curls", 3],
			["afro", 1.2],
			["twists", 1.5],
			["waves", 3.5],
			["dreads", 1.8],
			["cornrows", 1.3],
		],
		beards: [
			["none", 2],
			["shadow", 2],
			["stubble", 2],
			["full", 3.5],
			["goatee", 2.5],
			["chinstrap", 1],
			["mustache", 0.3],
			["soul", 0.8],
		],
	},
	white: {
		tone: [0.06, 0.3],
		nose: [16, 20],
		upper: [3.5, 6],
		lower: [6.5, 9.5],
		mouth: [26, 31],
		tilt: [-1, 2],
		monolid: 0,
		brow: [6, 9.5],
		hair: [
			["darkBrown", 3],
			["brown", 4],
			["lightBrown", 2.5],
			["blond", 2],
			["red", 0.6],
			["black", 1],
		],
		eyes: [
			["brown", 3],
			["hazel", 2],
			["green", 1.2],
			["blue", 3],
			["grey", 0.8],
		],
		styles: [
			["shaved", 1],
			["buzz", 2.5],
			["crew", 4],
			["crop", 4],
			["sidePart", 3],
			["fade", 2],
			["slickBack", 2],
			["quiff", 2.2],
			["long", 1.2],
		],
		beards: [
			["none", 3],
			["shadow", 3],
			["stubble", 3],
			["full", 2.5],
			["goatee", 1],
			["mustache", 0.5],
		],
	},
	brown: {
		tone: [0.32, 0.6],
		nose: [18, 23],
		upper: [5, 8],
		lower: [8, 11.5],
		mouth: [28, 33],
		tilt: [0, 2.5],
		monolid: 0.1,
		brow: [7, 10],
		hair: [
			["black", 6],
			["darkBrown", 3],
		],
		eyes: [
			["darkBrown", 5],
			["brown", 3],
			["hazel", 0.5],
		],
		styles: [
			["shaved", 1],
			["buzz", 3],
			["fade", 4],
			["crew", 3],
			["crop", 3],
			["sidePart", 1.5],
			["curls", 1],
			["slickBack", 1.5],
			["quiff", 1.5],
			["long", 0.7],
		],
		beards: [
			["none", 2.5],
			["shadow", 3],
			["stubble", 2.5],
			["full", 2.5],
			["goatee", 2],
			["mustache", 0.5],
		],
	},
	asian: {
		tone: [0.1, 0.32],
		nose: [18, 22],
		upper: [4.5, 7],
		lower: [7.5, 10.5],
		mouth: [26, 30],
		tilt: [1.5, 4.5],
		monolid: 0.65,
		brow: [6, 8.5],
		hair: [
			["black", 8],
			["darkBrown", 1],
		],
		eyes: [
			["darkBrown", 6],
			["brown", 2],
		],
		styles: [
			["buzz", 2],
			["crew", 3],
			["crop", 4],
			["sidePart", 2],
			["fade", 2],
			["slickBack", 1.2],
			["quiff", 2],
			["long", 0.5],
		],
		beards: [
			["none", 5],
			["shadow", 2],
			["stubble", 1.5],
			["goatee", 0.6],
		],
	},
};

type OfficeRole = Exclude<PersonRole, "player">;

type BuildSpec = { neck: Range; fat: Range; wide: Range };

export const BUILDS: Record<BuildName, BuildSpec> = {
	skill: { neck: [55, 63], fat: [0.05, 0.35], wide: [-3, 2] },
	big: { neck: [62, 72], fat: [0.25, 0.6], wide: [0, 4] },
	line: { neck: [72, 84], fat: [0.55, 1], wide: [3, 8] },
	office: { neck: [50, 60], fat: [0.15, 0.8], wide: [-2, 4] },
	coach: { neck: [53, 64], fat: [0.1, 0.6], wide: [-1, 3] },
};

export const OFFICE_ROLES: readonly PersonRole[] = ["gm", "owner", "coach"];

// The first age and how many years the range spans
export const AGE_RANGE: Record<OfficeRole, Range> = {
	gm: [34, 35],
	coach: [34, 37],
	owner: [50, 35],
};

export const BUILD_OF: Record<OfficeRole, BuildName> = {
	gm: "office",
	owner: "office",
	coach: "coach",
};

type ShapeSpec = {
	jaw?: number;
	chin?: number;
	jawY?: number;
	wide?: number;
	long?: number;
	nose?: number;
};

export const SHAPES: Record<ShapeName, ShapeSpec> = {
	oval: {},
	square: { jaw: 0.1, chin: 9, jawY: 5, wide: 1 },
	round: { wide: 4, long: -9, jaw: 0.06, chin: 5 },
	long: { wide: -4, long: 12, nose: 5 },
	heart: { jaw: -0.09, chin: -7, wide: 1 },
	block: { wide: 5, jaw: 0.13, chin: 11, long: 3, jawY: 8 },
	pear: { wide: 2, jaw: 0.12, chin: 6, jawY: 10, long: 2 },
	narrow: { wide: -6, long: 6, jaw: -0.04, chin: -2, nose: 3 },
};

export const STAFF_SPREAD = 1.7;

export const SHAPE_MIX: Weighted<ShapeName> = [
	["oval", 3],
	["square", 2.5],
	["round", 2],
	["long", 2],
	["heart", 1.5],
	["block", 1.5],
	["pear", 1.2],
	["narrow", 1.2],
];

export const FRAMES: Rgb[] = [
	[28, 26, 28],
	[70, 44, 28],
	[120, 124, 130],
	[20, 30, 52],
];

export const TEAMS: TeamColors[] = [
	["#aa0000", "#b3995d", "#ffffff"],
	["#0b2a55", "#c8102e", "#ffffff"],
	["#0f5132", "#f2c200", "#ffffff"],
	["#4f2683", "#ffc62f", "#ffffff"],
	["#11395f", "#e2731c", "#ffffff"],
	["#1d1d1f", "#b4975a", "#ffffff"],
	["#00607a", "#9ad1d4", "#ffffff"],
	["#7a1f2b", "#d9c9a3", "#ffffff"],
];

export const HEADBAND_WHITE: Rgb = [236, 236, 238];

export const SUITS: Rgb[] = [
	[30, 34, 46],
	[26, 34, 58],
	[24, 24, 27],
	[72, 76, 84],
	[54, 48, 44],
];

export const SHIRTS: Rgb[] = [
	[244, 245, 248],
	[244, 245, 248],
	[210, 224, 242],
	[238, 231, 218],
];

export const GREY: Rgb = [184, 180, 174];
