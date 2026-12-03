import { clamp, makeSeededRandom } from "@fne/kernel";
import { outfitterMark } from "./outfitters.ts";

// Flat-illustration portraits drawn on a canvas. Every measurement of a person is continuous and comes from a seed, so the same seed always draws the same person. Geometry lives in a 400 by 600 space with the eye line at y = 257.
const CX = 200;

// ---------- helpers ----------
// The kernel stream starts from the seed as given, so truncate to an unsigned integer first to keep every seed (fractional, negative or NaN) drawing the same portrait as before
const mulberry32 = (seed) => makeSeededRandom(seed >>> 0);
const gauss = (rng) =>
	Math.sqrt(-2 * Math.log(Math.max(rng(), 1e-9))) *
	Math.cos(2 * Math.PI * rng());
const lerp = (a, b, t) => a + (b - a) * t;
const pick = (rng, weighted) => {
	const total = weighted.reduce((sum, [, w]) => sum + w, 0);
	let r = rng() * total;
	for (const [value, w] of weighted) {
		r -= w;
		if (r <= 0) {
			return value;
		}
	}
	return weighted.at(-1)[0];
};
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const mul = (a, k) => a.map((x, i) => x * (Array.isArray(k) ? k[i] : k));
const rgba = (c, a = 1) =>
	`rgba(${c.map((x) => Math.round(clamp(x, 0, 255))).join(",")},${a})`;
const HEX_COLOR = /^#[\da-f]{6}$/i;
const FALLBACK_COLOR = [90, 96, 108];
export const hexToRgb = (hex) =>
	HEX_COLOR.test(hex)
		? [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
		: FALLBACK_COLOR;
const WHITE = [255, 255, 255];
const BLACK = [0, 0, 0];

// Catmull-Rom through the points, as a path.
const spline = (pts, closed = true) => {
	const path = new Path2D();
	const n = pts.length;
	const at = (i) => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
	path.moveTo(pts[0][0], pts[0][1]);
	for (let i = 0; i < (closed ? n : n - 1); i++) {
		const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
		path.bezierCurveTo(
			p1[0] + (p2[0] - p0[0]) / 6,
			p1[1] + (p2[1] - p0[1]) / 6,
			p2[0] - (p3[0] - p1[0]) / 6,
			p2[1] - (p3[1] - p1[1]) / 6,
			p2[0],
			p2[1],
		);
	}
	if (closed) {
		path.closePath();
	}
	return path;
};
const mirror = (half) => [
	...half,
	...half
		.slice(1, -1)
		.reverse()
		.map(([x, y]) => [2 * CX - x, y]),
];
const R = (dx, y) => [CX + dx, y];

const line = (ctx, path, color, width) => {
	ctx.strokeStyle = color;
	ctx.lineWidth = width;
	ctx.lineCap = "round";
	ctx.lineJoin = "round";
	ctx.stroke(path);
};
// Hair and beards are composed off screen one at a time, so every portrait shares a single scratch canvas instead of allocating two or three of its own
let scratch = null;
const layer = (source) => {
	scratch ??= document.createElement("canvas").getContext("2d");
	const { width, height } = source.canvas;
	const canvas = scratch.canvas;
	if (canvas.width !== width || canvas.height !== height || !scratch.reset) {
		canvas.width = width;
		canvas.height = height;
	} else {
		scratch.reset();
	}
	scratch.setTransform(source.getTransform());
	return scratch;
};
// Safari has no canvas filter, and a shadow is the one blur every browser draws, so a soft shape is a hard one moved off the page whose shadow lands back where it was. Shadow offsets and blur ignore the transform, hence the conversion to canvas pixels.
const FAR = 4000;
const soft = (ctx, path, color, blur, rule = "nonzero") => {
	const m = ctx.getTransform();
	ctx.save();
	ctx.shadowColor = color;
	ctx.shadowBlur = blur * Math.hypot(m.a, m.b);
	ctx.shadowOffsetX = FAR * m.a;
	ctx.shadowOffsetY = FAR * m.b;
	ctx.translate(-FAR, 0);
	ctx.fillStyle = "#000";
	ctx.fill(path, rule);
	ctx.restore();
};
const stamp = (ctx, other) => {
	ctx.save();
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.drawImage(other.canvas, 0, 0);
	ctx.restore();
};

// ---------- people ----------
const SKIN_STOPS = [
	[0.0, [244, 211, 190]],
	[0.22, [229, 186, 154]],
	[0.45, [203, 153, 116]],
	[0.65, [160, 110, 78]],
	[0.82, [116, 77, 54]],
	[1.0, [74, 49, 37]],
];
const skinColor = (t) => {
	for (let i = 1; i < SKIN_STOPS.length; i++) {
		const [t1, c1] = SKIN_STOPS[i];
		const [t0, c0] = SKIN_STOPS[i - 1];
		if (t <= t1) {
			return mix(c0, c1, (t - t0) / (t1 - t0));
		}
	}
	return SKIN_STOPS.at(-1)[1];
};
const HAIR_COLORS = {
	black: [24, 20, 19],
	darkBrown: [48, 33, 25],
	brown: [82, 56, 38],
	lightBrown: [122, 90, 58],
	blond: [186, 152, 96],
	red: [140, 66, 36],
};
const EYE_COLORS = {
	darkBrown: [52, 32, 20],
	brown: [92, 58, 32],
	hazel: [122, 98, 52],
	green: [84, 114, 76],
	blue: [84, 124, 164],
	grey: [116, 132, 142],
};
const GROUP_MIX = [
	["black", 56],
	["white", 27],
	["brown", 13],
	["asian", 4],
];
const GM_MIX = [
	["white", 55],
	["black", 28],
	["brown", 12],
	["asian", 5],
];
const GROUPS = {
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
const BUILDS = {
	skill: { neck: [55, 63], fat: [0.05, 0.35], wide: [-3, 2] },
	big: { neck: [62, 72], fat: [0.25, 0.6], wide: [0, 4] },
	line: { neck: [72, 84], fat: [0.55, 1], wide: [3, 8] },
	office: { neck: [50, 60], fat: [0.15, 0.8], wide: [-2, 4] },
	coach: { neck: [53, 64], fat: [0.1, 0.6], wide: [-1, 3] },
};
const OFFICE_ROLES = ["gm", "owner", "coach"];
// The first age and how many years the range spans
const AGE_RANGE = { gm: [34, 35], coach: [34, 37], owner: [50, 35] };
const BUILD_OF = { gm: "office", owner: "office", coach: "coach" };
// top and side are hair thickness beyond the skull, dense is coverage, kind picks the texture
const STYLES = {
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
const YOUNG_STYLES = [
	"highTop",
	"afro",
	"twists",
	"curls",
	"dreads",
	"cornrows",
	"long",
	"quiff",
];
const SHAPES = {
	oval: {},
	square: { jaw: 0.1, chin: 9, jawY: 5, wide: 1 },
	round: { wide: 4, long: -9, jaw: 0.06, chin: 5 },
	long: { wide: -4, long: 12, nose: 5 },
	heart: { jaw: -0.09, chin: -7, wide: 1 },
	block: { wide: 5, jaw: 0.13, chin: 11, long: 3, jawY: 8 },
	pear: { wide: 2, jaw: 0.12, chin: 6, jawY: 10, long: 2 },
	narrow: { wide: -6, long: 6, jaw: -0.04, chin: -2, nose: 3 },
};
const STAFF_SPREAD = 1.7;
const SHAPE_MIX = [
	["oval", 3],
	["square", 2.5],
	["round", 2],
	["long", 2],
	["heart", 1.5],
	["block", 1.5],
	["pear", 1.2],
	["narrow", 1.2],
];
const FRAMES = [
	[28, 26, 28],
	[70, 44, 28],
	[120, 124, 130],
	[20, 30, 52],
];
const TEAMS = [
	["#aa0000", "#b3995d", "#ffffff"],
	["#0b2a55", "#c8102e", "#ffffff"],
	["#0f5132", "#f2c200", "#ffffff"],
	["#4f2683", "#ffc62f", "#ffffff"],
	["#11395f", "#e2731c", "#ffffff"],
	["#1d1d1f", "#b4975a", "#ffffff"],
	["#00607a", "#9ad1d4", "#ffffff"],
	["#7a1f2b", "#d9c9a3", "#ffffff"],
];
const SUITS = [
	[30, 34, 46],
	[26, 34, 58],
	[24, 24, 27],
	[72, 76, 84],
	[54, 48, 44],
];
const SHIRTS = [
	[244, 245, 248],
	[244, 245, 248],
	[210, 224, 242],
	[238, 231, 218],
];
const GREY = [184, 180, 174];

const FEMALE_STYLES = {
	black: [
		["braids", 4],
		["curlyLong", 3],
		["afro", 1.2],
		["lob", 1.5],
		["bun", 2.5],
		["ponytail", 2.5],
		["longStraight", 2],
		["bob", 1.5],
	],
	white: [
		["longStraight", 4],
		["longWavy", 3],
		["lob", 3],
		["bob", 2.5],
		["ponytail", 3],
		["bun", 2],
		["pixie", 1],
	],
	brown: [
		["longStraight", 4],
		["longWavy", 3.5],
		["lob", 2],
		["bob", 1.5],
		["ponytail", 3],
		["bun", 2],
		["curlyLong", 1],
		["pixie", 0.5],
	],
	asian: [
		["longStraight", 4],
		["lob", 3],
		["bob", 3],
		["ponytail", 3],
		["bun", 2],
		["pixie", 1],
		["longWavy", 1],
	],
};
const ATHLETE_STYLES = ["ponytail", "bun", "braids"];
const ATHLETE_STYLE_BOOST = 2.5;
const FEMALE_NECK = {
	player: [38, 45],
	gm: [35, 42],
	owner: [35, 42],
	coach: [36, 43],
};
const FEMALE_GREY = 0.45;
const BLOUSES = [
	[244, 245, 248],
	[238, 231, 218],
	[214, 226, 240],
	[232, 208, 206],
	[36, 40, 52],
];
const EARRINGS = [
	[214, 180, 92],
	[222, 224, 230],
];

// A woman keeps the skull, tone and eyes the seed gave her; the jaw, brows, lips, neck and hair change, drawn from a separate random stream so men stay as they were
const feminize = (p) => {
	const rng = mulberry32(p.seed * 4513 + 29);
	const gm = OFFICE_ROLES.includes(p.role);
	const hw = p.hw - 3;
	const narrow = hw / p.hw;
	const styles = FEMALE_STYLES[p.group].map(([name, weight]) => [
		name,
		!gm && ATHLETE_STYLES.includes(name)
			? weight * ATHLETE_STYLE_BOOST
			: weight,
	]);
	const grey = p.grey * FEMALE_GREY;
	return {
		...p,
		female: true,
		hw,
		temple: p.temple * narrow,
		jaw: hw * clamp((p.jaw / p.hw) * 0.9, 0.62, 0.75),
		chinW: clamp(p.chinW - 8, 16, 27),
		jawY: p.jawY - 4,
		yC: p.yC - 5,
		fat: p.fat * 0.6,
		style: pick(rng, styles),
		fringe: rng() < 0.3,
		beard: "none",
		underStubble: false,
		recede: Math.min(p.recede, 0.1),
		hair: mix(p.hairBase, GREY, grey),
		browColor: mix(p.hairBase, mul(GREY, 0.8), grey * 0.55),
		neckW: lerp(...FEMALE_NECK[p.role], rng()),
		browThick: p.browThick * 0.5,
		browArch: p.browArch + 1.8,
		browY: p.browY - 4,
		browLen: p.browLen - 3,
		eyeW: p.eyeW + 3,
		eyeUp: p.eyeUp + 1.3,
		eyeLow: p.eyeLow + 0.4,
		noseW: p.noseW * 0.82,
		bridge: p.bridge * 0.8,
		mouthW: p.mouthW * 0.95,
		upper: p.upper * 1.25,
		lower: p.lower * 1.2,
		corner: p.corner + 1,
		earring: rng() < 0.6 ? EARRINGS[Math.floor(rng() * EARRINGS.length)] : null,
		shirt: BLOUSES[Math.floor(rng() * BLOUSES.length)],
		headband:
			!gm && rng() < 0.14 ? (rng() < 0.5 ? [236, 236, 238] : p.team[0]) : null,
	};
};

// What a head coach wears is rolled from its own stream, so the face and body a seed gives stay the same whatever the role adds
const COACH_KINDS = [
	["hoodie", 40],
	["zip", 25],
	["polo", 20],
	["tee", 15],
];
const NEUTRAL_SHARE = 0.2;
const CAP_SHARE = 0.15;
// A cap would sit on top of the volume of any other style
const CAP_STYLES = [
	"bald",
	"horseshoe",
	"shaved",
	"buzz",
	"fade",
	"crew",
	"crop",
	"sidePart",
];
const NEUTRALS = [
	[150, 154, 162],
	[236, 238, 242],
	[112, 116, 124],
];
const OWNER_TIES = [
	[
		[34, 40, 66],
		[150, 156, 176],
	],
	[
		[110, 28, 44],
		[200, 190, 170],
	],
	[
		[58, 62, 72],
		[196, 200, 210],
	],
	[
		[28, 58, 84],
		[188, 168, 110],
	],
	[
		[44, 48, 56],
		[120, 126, 140],
	],
];
const OPEN_COLLAR_SHARE = 0.25;
const ABBREV_MAX = 4;
const abbrevOf = (text) => {
	const clean = String(text ?? "")
		.toUpperCase()
		.replace(/[^\dA-Z]/g, "")
		.slice(0, ABBREV_MAX);
	return clean === "" ? undefined : clean;
};
const dress = (p, teamAbbrev) => {
	const rng = mulberry32(p.seed * 6271 + 101);
	if (p.role === "coach") {
		const kind = pick(rng, COACH_KINDS);
		const neutral = rng() < NEUTRAL_SHARE;
		const neutralIndex = Math.floor(rng() * NEUTRALS.length);
		const capRoll = rng();
		const buttons = rng() < 0.5 ? 2 : 3;
		return {
			...p,
			abbrev: abbrevOf(teamAbbrev),
			apparel: {
				kind,
				neutral,
				neutralIndex,
				cap: !p.female && CAP_STYLES.includes(p.style) && capRoll < CAP_SHARE,
				buttons,
			},
		};
	}
	if (p.role === "owner") {
		const [tie, tieAccent] = OWNER_TIES[Math.floor(rng() * OWNER_TIES.length)];
		return {
			...p,
			tie,
			tieAccent,
			openCollar: !p.female && rng() < OPEN_COLLAR_SHARE,
		};
	}
	return p;
};

// A face reads as alive when mouth, cheeks, lower lids and brows move together, so one mood sets all four. It has its own random stream, so adding it changed no one's features.
const MOODS = {
	grin: { smile: 1, open: 1 },
	smile: { smile: 0.8, open: 0 },
	smirk: { smile: 0.6, open: 0, lopsided: true },
	calm: { smile: 0.3, open: 0 },
};
const MOOD_MIX = {
	player: [
		["grin", 3],
		["smile", 4],
		["smirk", 2],
		["calm", 1.5],
	],
	gm: [
		["grin", 2],
		["smile", 5],
		["smirk", 2],
		["calm", 1],
	],
	coach: [
		["grin", 1],
		["smile", 3],
		["smirk", 2],
		["calm", 3],
	],
	owner: [
		["grin", 1],
		["smile", 4],
		["smirk", 2],
		["calm", 2],
	],
};
const moodOf = (seed, role) => {
	const rng = mulberry32(seed * 6007 + 41);
	const mood = MOODS[pick(rng, MOOD_MIX[role])];
	return {
		smile: mood.smile * lerp(0.85, 1.1, rng()),
		open: mood.open * lerp(0.8, 1.1, rng()),
		smirk: mood.lopsided ? (rng() < 0.5 ? -1 : 1) : 0,
		browLift: lerp(0.5, 2.5, rng()),
	};
};

export const makePerson = ({
	seed,
	role = "player",
	age: ageOverride,
	group: groupOverride,
	tone: toneOverride,
	hair: hairOverride,
	team: teamOverride,
	number,
	teamAbbrev,
	sex = "male",
}) => {
	const rng = mulberry32(seed * 7919 + 13);
	const u = (lo, hi) => lerp(lo, hi, rng());
	const g = (sigma) => clamp(gauss(rng), -2.2, 2.2) * sigma;
	const gm = OFFICE_ROLES.includes(role);
	// Staff faces spread wider than players', whose helmets and numbers already tell them apart
	const gv = (sigma) => g(sigma * (gm ? STAFF_SPREAD : 1));
	const groupName = pick(rng, GROUP_MIX);
	const gmGroup = pick(rng, GM_MIX);
	const groupKey = groupOverride ?? (gm ? gmGroup : groupName);
	const group = GROUPS[groupKey];
	const playerAge = 21 + Math.floor(rng() ** 1.5 * 16);
	const [ageFrom, ageSpan] = AGE_RANGE[role] ?? AGE_RANGE.gm;
	const officeAge = ageFrom + Math.floor(((rng() + rng()) / 2) * ageSpan);
	const age = ageOverride ?? (gm ? officeAge : playerAge);
	const playerBuild = pick(rng, [
		["skill", 5],
		["big", 3],
		["line", 3],
	]);
	const build = BUILDS[BUILD_OF[role] ?? playerBuild];
	const fat = clamp(u(...build.fat) + (gm ? (age - 45) / 120 : 0), 0, 1);
	const shape = SHAPES[pick(rng, SHAPE_MIX)];
	const tall = shape.long ?? 0;
	const hw = 86.5 + u(...build.wide) + g(2.4) + (shape.wide ?? 0);
	const toneRoll = rng();
	const tone = lerp(group.tone[0], group.tone[1], toneOverride ?? toneRoll);
	const skin = skinColor(tone).map((c, i) => c * (1 + g(0.02) * (1 - i)));
	const hairName = pick(rng, group.hair);
	const styleRoll = rng();
	const playerStyle = pick(rng, group.styles);
	const officeStyle = pick(
		rng,
		group.styles
			.filter(([name]) => !YOUNG_STYLES.includes(name))
			.concat([
				["sidePart", 2],
				["crew", 2],
			]),
	);
	const bald = gm && age > 44 && styleRoll < (age - 40) / 45;
	const style = bald
		? styleRoll < 0.1
			? "bald"
			: "horseshoe"
		: gm && YOUNG_STYLES.includes(playerStyle)
			? officeStyle
			: playerStyle;
	const playerBeard = pick(rng, group.beards);
	const shaved = rng() < 0.3;
	const beard = !gm
		? playerBeard
		: shaved
			? "none"
			: ["chinstrap", "soul"].includes(playerBeard)
				? "goatee"
				: playerBeard;
	const greyNoise = g(0.2);
	const grey = clamp((age - 42) / 26 + greyNoise, 0, 1);
	const hairBase = hairOverride ?? HAIR_COLORS[hairName];
	const seededTeam = TEAMS[Math.floor(rng() * TEAMS.length)];
	const team = (teamOverride ?? seededTeam).map(hexToRgb);
	const person = {
		seed,
		role,
		age,
		group: groupKey,
		fat,
		hw,
		tone,
		skin,
		style,
		beard,
		hairBase,
		grey,
		hair: mix(hairBase, GREY, grey),
		browColor: mix(hairBase, mul(GREY, 0.8), grey * 0.55),
		iris: EYE_COLORS[pick(rng, group.eyes)],
		temple: hw * (0.955 + g(0.012)),
		jaw:
			hw *
			clamp(0.79 + (shape.jaw ?? 0) * 0.7 + gv(0.04) + fat * 0.05, 0.66, 0.92),
		chinW: clamp(30 + (shape.chin ?? 0) * 0.6 + gv(4) + fat * 3, 20, 46),
		jawY: 350 + (shape.jawY ?? 0) * 0.6 + tall * 0.5 + g(3.5),
		yT: 118 + g(3.5),
		yC: 396 + tall + g(5) + fat * 2,
		yN: 320 + (shape.nose ?? 0) + tall * 0.3 + gv(4),
		mouthGap: 26 + gv(2.2),
		eyeDx: 41 + gv(1.8),
		eyeW: 42 + gv(1.8),
		eyeUp: 8.6 + gv(0.8),
		eyeLow: 5 + g(0.5),
		eyeTilt: u(...group.tilt) + g(0.8),
		monolid: rng() < group.monolid,
		crease: 4.6 + g(0.8),
		browY: 232 + gv(2.4),
		browThick: u(...group.brow),
		browArch: 3 + gv(1.6),
		browTilt: gv(1.8),
		browLen: 50 + g(3),
		browGap: 15 + g(2.5),
		noseW: u(...group.nose) + gv(0.8),
		bridge: 7 + gv(1),
		noseTip: gv(1),
		mouthW: u(...group.mouth) + gv(1.2),
		upper: u(...group.upper),
		lower: u(...group.lower),
		corner: g(1.1) + (gm ? -0.6 : 0),
		earOut: 8.5 + gv(2),
		earSize: 1 + gv(0.08),
		neckW: u(...build.neck),
		hairline: 0.33 + g(0.03),
		recede: clamp(
			Math.abs(g(0.2)) + Math.max(0, age - 28) * 0.012 * rng(),
			0,
			0.9,
		),
		beardLen: u(4, 16),
		team,
		stripes: rng() < 0.5,
		number,
		suit: SUITS[Math.floor(rng() * SUITS.length)],
		shirt: SHIRTS[Math.floor(rng() * SHIRTS.length)],
		tieStripe: rng() < 0.5,
		strandSeed: Math.floor(rng() * 1e9),
		tiltHead: g(0.017),
		browSkew: g(1.1),
		glasses:
			gm && rng() < 0.2 + (age - 40) / 90
				? {
						frame: FRAMES[Math.floor(rng() * FRAMES.length)],
						round: rng() < 0.4,
						thick: 1.5 + rng() * 1.3,
					}
				: null,
		headband:
			!gm && rng() < 0.08 ? (rng() < 0.5 ? [236, 236, 238] : team[0]) : null,
		freckles:
			tone < 0.22 && rng() < (["red", "blond"].includes(hairName) ? 0.5 : 0.1),
		mole: rng() < 0.12 ? [g(30), 306 + g(26)] : null,
		underStubble: rng() < 0.45,
		...moodOf(seed, role),
	};
	return dress(sex === "female" ? feminize(person) : person, teamAbbrev);
};

// ---------- head ----------
const jawMid = (p) => (p.jaw + p.chinW) / 2 + p.fat * 3;
const headHalf = (p) => {
	const { hw, yT, yC, jaw, jawY, chinW, fat, temple } = p;
	const cheek = hw * (0.93 + fat * 0.04);
	return [
		R(0, yT),
		R(hw * 0.42, yT + 5),
		R(hw * 0.74, yT + 24),
		R(hw * 0.92, yT + 58),
		R(temple, 205),
		R(hw, 256),
		R(hw * 0.985, 290),
		R(cheek, 318),
		R((cheek + jaw) / 2 + fat * 2, (318 + jawY) / 2),
		R(jaw, jawY),
		R(jawMid(p), (jawY + yC) / 2 + 3),
		R(chinW, yC - 9),
		R(chinW * 0.55, yC - 1.5),
		R(0, yC),
	];
};
const sideAt = (half, y) => {
	for (let i = 1; i < half.length; i++) {
		const [x0, y0] = half[i - 1];
		const [x1, y1] = half[i];
		if (y <= y1) {
			return x0 - CX + ((x1 - x0) * (y - y0)) / (y1 - y0 || 1);
		}
	}
	return 0;
};

// ---------- flat render: every shape has a hard edge, volume comes from two or three tones per material ----------
const fill = (ctx, path, color) => {
	ctx.fillStyle = color;
	ctx.fill(path);
};
const ellipse = (x, y, rx, ry, rot = 0) => {
	const path = new Path2D();
	path.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
	return path;
};
const poly = (pts) => {
	const path = new Path2D();
	pts.forEach(([x, y], i) => (i === 0 ? path.moveTo(x, y) : path.lineTo(x, y)));
	path.closePath();
	return path;
};
const lens = (x0, y0, x1, y1, bulge, width) => {
	const len = Math.hypot(x1 - x0, y1 - y0) || 1;
	const nx = -(y1 - y0) / len;
	const ny = (x1 - x0) / len;
	const mx = (x0 + x1) / 2;
	const my = (y0 + y1) / 2;
	const path = new Path2D();
	path.moveTo(x0, y0);
	path.quadraticCurveTo(
		mx + nx * (bulge + width),
		my + ny * (bulge + width),
		x1,
		y1,
	);
	path.quadraticCurveTo(
		mx + nx * (bulge - width),
		my + ny * (bulge - width),
		x0,
		y0,
	);
	return path;
};
const INK_W = 2.2;

// Light on dark skin reads as a warm sheen, while a white highlight turns it grey
const WARM_SHEEN = [214, 150, 104];
const palette = (p) => {
	const { skin, tone } = p;
	return {
		base: skin,
		shadow: mul(skin, p.female ? [0.9, 0.84, 0.82] : [0.87, 0.8, 0.77]),
		cast: mul(skin, [0.76, 0.67, 0.63]),
		deep: mul(skin, [0.66, 0.55, 0.51]),
		line: mul(skin, [0.4, 0.28, 0.25]),
		light: mix(
			skin,
			mix([255, 242, 226], WARM_SHEEN, tone),
			lerp(0.3, 0.22, tone),
		),
		lip: p.female
			? mix(skin, mix([206, 86, 98], [130, 54, 64], tone), 0.72)
			: mix(skin, mix([198, 104, 100], [122, 66, 66], tone), 0.5),
		hairLight:
			p.hair[0] + p.hair[1] + p.hair[2] < 170
				? mix(p.hair, [132, 140, 160], 0.26)
				: mix(p.hair, WHITE, 0.24),
		hairDark: mix(p.hair, BLACK, 0.3),
	};
};

// Soft light over the flat tones: the key light from the viewer's left catches the forehead, the nose bridge and the cheekbones, and the eye sockets and the underside of the jaw fall into shade
const BLUSH = [214, 92, 78];
const drawLight = (ctx, p, c, head) => {
	soft(ctx, shadePlane(p), rgba(c.shadow), 10);
	const around = new Path2D();
	around.rect(CX - 300, -200, 600, 900);
	around.addPath(head);
	soft(ctx, around, rgba(c.cast, 0.7), 20, "evenodd");
	soft(ctx, ellipse(CX - 8, p.yT + 52, p.hw * 0.5, 36), rgba(c.light, 0.5), 24);
	for (const s of [-1, 1]) {
		soft(
			ctx,
			ellipse(CX + s * (p.eyeDx + 2), 249, p.eyeW * 0.62, 10),
			rgba(c.cast, (s < 0 ? 0.28 : 0.4) * (1 - p.tone * 0.7)),
			9,
		);
	}
	soft(ctx, ellipse(CX - 3, p.yN - 36, 3.4, 15), rgba(c.light, 0.6), 4);
	soft(ctx, ellipse(CX, p.yC + 10, p.chinW * 1.8, 16), rgba(c.cast, 0.5), 12);
	soft(ctx, ellipse(CX + 4, p.yN + 5, p.noseW * 0.8, 4), rgba(c.cast, 0.55), 4);
};
// A smile lifts and rounds the cheeks, and warm blood shows through them
const drawCheeks = (ctx, p, c) => {
	const warmth = lerp(0.16, 0.05, p.tone) * (p.female ? 1.4 : 1);
	const blush = mix(p.skin, BLUSH, 0.6);
	for (const s of [-1, 1]) {
		const pull = smileOn(p, s);
		const x = CX + s * (p.mouthW + 15);
		const y = p.yN - 6 - pull * 4;
		soft(
			ctx,
			ellipse(x, y, 26, 17),
			rgba(blush, warmth * (1 + pull * 0.5)),
			20,
		);
		soft(
			ctx,
			ellipse(x - s * 3, y - 8, 11, 6.5),
			rgba(c.light, (0.25 + pull * 0.3) * (s < 0 ? 1 : 0.5)),
			7,
		);
	}
};

// The plane of the face that turns away from the key light.
const shadePlane = (p) => {
	const { hw, yT, yC, jaw, jawY, chinW } = p;
	const path = spline(
		[
			R(hw * 0.62, yT - 70),
			R(hw * 0.76, yT + 50),
			R(hw * 0.84, 212),
			R(hw * 0.9, 256),
			R(hw * 0.78, 292),
			R(hw * 0.66, 326),
			R(jaw * 0.8, jawY + 4),
			R(chinW * 1.15, yC - 17),
			R(chinW * 0.8, yC + 40),
		],
		false,
	);
	path.lineTo(CX + hw + 120, yC + 40);
	path.lineTo(CX + hw + 120, yT - 70);
	path.closePath();
	return path;
};

const drawEar = (ctx, p, c, s) => {
	const cx = CX + s * (p.hw + p.earOut * 0.3);
	const cy = (p.browY + p.yN) / 2 + 2;
	const ry = ((p.yN - p.browY) / 2 - 2) * p.earSize;
	const ear = ellipse(cx, cy, p.earOut, ry, s * 0.13);
	fill(ctx, ear, rgba(s > 0 ? c.shadow : c.base));
	fill(
		ctx,
		ellipse(cx - s * 1.5, cy + 1, p.earOut * 0.5, ry * 0.62, s * 0.13),
		rgba(s > 0 ? c.deep : c.shadow),
	);
	if (p.earring) {
		fill(
			ctx,
			ellipse(cx - s * 1.5, cy + ry * 0.86, 2.8, 2.8),
			rgba(mul(p.earring, s > 0 ? 0.8 : 1)),
		);
	}
	if (p.ink) {
		line(ctx, ear, rgba(c.line), INK_W);
	}
};

const drawNose = (ctx, p, c) => {
	const { yN, noseW: w, bridge } = p;
	const tip = p.noseTip;
	fill(
		ctx,
		spline([
			[CX + bridge * 0.55, yN - 52],
			[CX + w * 0.62, yN - 22],
			[CX + w * 0.98, yN - 10],
			[CX + w * 0.82, yN - 2.5],
			[CX + w * 0.4, yN - 9 + tip],
			[CX + bridge * 0.3, yN - 30],
		]),
		rgba(c.shadow, p.female ? 0.45 : 1),
	);
	fill(
		ctx,
		lens(CX - w * 0.78, yN - 1, CX + w * 0.78, yN - 1, 4.2 + tip * 0.5, 4.2),
		rgba(c.deep, p.female ? 0.6 : 1),
	);
	for (const s of [-1, 1]) {
		const wing = new Path2D();
		wing.moveTo(CX + s * (w - 2.5), yN - 13);
		wing.bezierCurveTo(
			CX + s * (w + 2.2),
			yN - 11,
			CX + s * (w + 2.2),
			yN - 3,
			CX + s * (w - 3),
			yN - 0.5,
		);
		line(ctx, wing, rgba(c.line, p.female ? 0.3 : 0.5), 1.4);
	}
	fill(ctx, ellipse(CX - 2.5, yN - 14 + tip, w * 0.28, 3.6), rgba(c.light));
};

// How much a side of the face takes part in the smile. A smirk pulls one side up and leaves the other slack.
const smileOn = (p, s) =>
	p.smile * (p.smirk === 0 ? 1 : p.smirk === s ? 1.35 : 0.55);
const eyeGeom = (p, s) => {
	const ex = CX + s * p.eyeDx;
	const w = p.eyeW;
	const yE = 257;
	const squint = smileOn(p, s);
	const up = (p.monolid ? p.eyeUp * 0.82 : p.eyeUp) * (1 - squint * 0.07);
	const lowLid = p.eyeLow * (1 - squint * 0.22);
	const inner = [ex - s * w * 0.5, yE + 1.6];
	const outer = [ex + s * w * 0.5, yE - p.eyeTilt];
	const u0 = [ex - s * w * 0.24, yE - up * 1.42];
	const u1 = [ex + s * w * 0.22, yE - up * 1.36 - p.eyeTilt * 0.6];
	const l0 = [ex + s * w * 0.2, yE + lowLid * 1.36 - p.eyeTilt * 0.4];
	const l1 = [ex - s * w * 0.22, yE + lowLid * 1.3];
	const shape = new Path2D();
	shape.moveTo(...inner);
	shape.bezierCurveTo(...u0, ...u1, ...outer);
	shape.bezierCurveTo(...l0, ...l1, ...inner);
	const lid = new Path2D();
	lid.moveTo(...inner);
	lid.bezierCurveTo(...u0, ...u1, outer[0] + s * 2.2, outer[1] - 0.8);
	const low = new Path2D();
	low.moveTo(outer[0], outer[1]);
	low.bezierCurveTo(...l0, ...l1, ex - s * w * 0.3, yE + lowLid * 0.9);
	return {
		ex,
		yE,
		w,
		up,
		lowLid,
		squint,
		inner,
		outer,
		u0,
		u1,
		shape,
		lid,
		low,
	};
};
const SCLERA = [247, 242, 236];
const IRIS_R = 10.2;
const irisFill = (ctx, p, ix, iy) => {
	const grad = ctx.createRadialGradient(ix, iy + 2.5, 0.5, ix, iy, IRIS_R);
	grad.addColorStop(0, rgba(mix(p.iris, WHITE, 0.32)));
	grad.addColorStop(0.5, rgba(p.iris));
	grad.addColorStop(0.82, rgba(mix(p.iris, BLACK, 0.3)));
	grad.addColorStop(1, rgba(mix(p.iris, BLACK, 0.72)));
	return grad;
};
const drawEyeball = (ctx, p, c, e, s) => {
	ctx.save();
	ctx.clip(e.shape);
	ctx.fillStyle = rgba(mul(SCLERA, s > 0 ? 0.94 : 1));
	ctx.fillRect(e.ex - 30, e.yE - 20, 60, 40);
	soft(ctx, ellipse(e.inner[0], e.inner[1], 7, 7), rgba(c.cast, 0.45), 6);
	soft(ctx, ellipse(e.outer[0], e.outer[1], 7, 7), rgba(c.cast, 0.35), 6);
	const ix = e.ex + s * 0.4;
	const iy = e.yE - 2;
	fill(ctx, ellipse(ix, iy, IRIS_R, IRIS_R), irisFill(ctx, p, ix, iy));
	fill(ctx, ellipse(ix, iy, 3.9, 3.9), "#0b0808");
	const lidShade = ctx.createLinearGradient(0, e.yE - e.up * 1.3, 0, e.yE + 1);
	lidShade.addColorStop(0, `rgba(40,20,14,${lerp(0.55, 0.3, p.tone)})`);
	lidShade.addColorStop(1, "rgba(40,20,14,0)");
	ctx.fillStyle = lidShade;
	ctx.fillRect(e.ex - 30, e.yE - 20, 60, 21);
	fill(ctx, ellipse(ix - 3.4, iy - 3.3, 2.5, 2.5), "rgba(255,255,255,0.95)");
	fill(ctx, ellipse(ix + 3.6, iy + 2.6, 1.1, 1.1), "rgba(255,255,255,0.7)");
	ctx.restore();
};
const drawEye = (ctx, p, c, s) => {
	const e = eyeGeom(p, s);
	const age = clamp((p.age - 26) / 40, 0, 1);
	soft(
		ctx,
		ellipse(e.ex, e.yE - e.up - 3, e.w * 0.55, 5.5),
		rgba(c.cast, 0.55),
		5,
	);
	drawEyeball(ctx, p, c, e, s);
	line(ctx, e.lid, rgba(mix(c.line, BLACK, 0.65)), p.female ? 4.2 : 3.2);
	if (p.female) {
		const lash = new Path2D();
		lash.moveTo(e.outer[0] - s * 3, e.outer[1] - 1.5);
		lash.quadraticCurveTo(
			e.outer[0] + s * 3,
			e.outer[1] - 2,
			e.outer[0] + s * 7.5,
			e.outer[1] - 5.5,
		);
		line(ctx, lash, rgba(mix(c.line, BLACK, 0.65)), 2.4);
	}
	line(ctx, e.low, rgba(c.line, 0.6), 1.2);
	if (!p.monolid) {
		const crease = new Path2D();
		crease.moveTo(e.inner[0] + s * 5, e.inner[1] - p.crease - 3);
		crease.bezierCurveTo(
			e.u0[0],
			e.u0[1] - p.crease,
			e.u1[0],
			e.u1[1] - p.crease,
			e.outer[0] + s * 2,
			e.outer[1] - p.crease * 0.7,
		);
		line(ctx, crease, rgba(c.line, 0.5), 1.2);
	}
	// A smile pushes the cheek up into the lower lid
	const cheekLine = new Path2D();
	cheekLine.moveTo(e.ex - s * e.w * 0.3, e.yE + e.lowLid + 6);
	cheekLine.quadraticCurveTo(
		e.ex + s * e.w * 0.08,
		e.yE + e.lowLid + 9 - e.squint * 1.5,
		e.ex + s * e.w * 0.46,
		e.yE + e.lowLid + 2,
	);
	line(ctx, cheekLine, rgba(c.line, e.squint * 0.3 + age * 0.25), 1.1);
	if (p.age > 40 || e.squint > 0.7) {
		const depth = Math.max(clamp((p.age - 40) / 50, 0, 0.45), e.squint * 0.25);
		for (const k of [0, 1]) {
			const crow = new Path2D();
			crow.moveTo(e.outer[0] + s * 5, e.outer[1] + k * 3);
			crow.lineTo(e.outer[0] + s * 11, e.outer[1] - 2 + k * 6.5);
			line(ctx, crow, rgba(c.line, depth * (p.female ? 0.5 : 1)), 1);
		}
	}
};

const drawBrow = (ctx, p, s) => {
	const x0 = CX + s * p.browGap;
	const lift = p.smile * p.browLift + (p.smirk === s ? 2.5 : 0);
	const y0 = p.browY + p.browTilt * 0.6 + s * p.browSkew - lift;
	const p0 = [x0, y0 + 1];
	const p1 = [x0 + s * p.browLen * 0.6, y0 - p.browArch * 2.2];
	const p2 = [x0 + s * p.browLen, y0 + 3 - p.browTilt];
	const at = (k) => [
		(1 - k) ** 2 * p0[0] + 2 * (1 - k) * k * p1[0] + k * k * p2[0],
		(1 - k) ** 2 * p0[1] + 2 * (1 - k) * k * p1[1] + k * k * p2[1],
	];
	const thick = (k) =>
		p.browThick * 1.08 * (1 - 0.74 * k ** 1.4) * (k < 0.08 ? 0.8 : 1);
	const topEdge = [];
	const lowEdge = [];
	for (let i = 0; i <= 8; i++) {
		const [x, y] = at(i / 8);
		topEdge.push([x, y - thick(i / 8) / 2]);
		lowEdge.push([x, y + thick(i / 8) / 2]);
	}
	const brow = spline([...topEdge, ...lowEdge.reverse()]);
	const color = mix(p.browColor, BLACK, 0.12);
	soft(ctx, brow, rgba(color, 0.6), 2.5);
	fill(ctx, brow, rgba(color, 0.9));
};

// A smile lifts the corners and stretches the lips, and a grin parts them over the upper teeth
const mouthShape = (p) => {
	const yM = p.yN + p.mouthGap;
	const w = p.mouthW * (1 + p.smile * 0.1 + p.open * 0.06);
	const rest = p.corner + (mulberry32(p.strandSeed + 12)() < 0.3 ? 2.4 : 0);
	const lift = (s) => rest + smileOn(p, s) * 7.5;
	const sag = p.smile * 1.6;
	const gape = p.open * p.smile * 9;
	return { yM, w, lift, sag, gape };
};
const mouthPaths = (p) => {
	const { yM, w, lift, sag, gape } = mouthShape(p);
	const corner = (s) => R(s * w, yM - lift(s));
	const top55 = (s) => yM + sag * 0.5 - lift(s) * 0.3 - gape * 0.15;
	const top0 = yM + 0.3 + sag - gape * 0.2;
	const bot55 = (s) => (gape ? yM + gape * 0.75 - lift(s) * 0.25 : top55(s));
	const bot0 = gape ? yM + gape : top0;
	const lineAll = [
		corner(-1),
		R(-w * 0.55, top55(-1)),
		R(-w * 0.16, top0 + 0.6),
		R(0, top0),
		R(w * 0.16, top0 + 0.6),
		R(w * 0.55, top55(1)),
		corner(1),
	];
	const bottomLine = gape
		? [
				corner(-1),
				R(-w * 0.55, bot55(-1)),
				R(0, bot0),
				R(w * 0.55, bot55(1)),
				corner(1),
			]
		: lineAll;
	const upperT = p.upper * (1 - p.open * 0.2);
	const lowerT = p.lower * (1 - p.smile * 0.15 - p.open * 0.15);
	const lipTop = [
		corner(-1),
		R(-w * 0.55, top55(-1) - upperT * 0.72),
		R(-w * 0.17, top0 - upperT),
		R(0, top0 - upperT * 0.74),
		R(w * 0.17, top0 - upperT),
		R(w * 0.55, top55(1) - upperT * 0.72),
		corner(1),
	];
	const lipLow = [
		R(w * 0.55, bot55(1) + lowerT * 0.78),
		R(0, bot0 + lowerT),
		R(-w * 0.55, bot55(-1) + lowerT * 0.78),
	];
	const inner = lineAll.slice(1, -1);
	return {
		yM,
		w,
		gape,
		top0,
		bot0,
		chin: bot0 + lowerT,
		corners: [corner(-1), corner(1)],
		mouthLine: spline(lineAll, false),
		upper: spline([...lipTop, ...inner.reverse()]),
		lower: spline([...bottomLine, ...lipLow]),
		opening: gape
			? spline([...lineAll, ...bottomLine.slice(1, -1).reverse()])
			: null,
	};
};
const TEETH = [242, 238, 230];
const drawTeeth = (ctx, p, c, m) => {
	fill(ctx, m.opening, rgba(mix(c.lip, BLACK, 0.75)));
	ctx.save();
	ctx.clip(m.opening);
	fill(ctx, ellipse(CX, m.top0 - 3, m.w * 0.8, m.gape * 0.62 + 3), rgba(TEETH));
	fill(ctx, ellipse(CX, m.bot0 + 2, m.w * 0.42, 2.6), rgba(mul(TEETH, 0.82)));
	for (const s of [-1, 1]) {
		soft(
			ctx,
			ellipse(CX + s * m.w * 0.95, m.yM, m.w * 0.24, m.gape + 4),
			rgba(mix(c.lip, BLACK, 0.8), 0.9),
			5,
		);
	}
	const shade = ctx.createLinearGradient(0, m.top0 - 3, 0, m.top0 + 4);
	shade.addColorStop(0, "rgba(60,30,24,0.45)");
	shade.addColorStop(1, "rgba(60,30,24,0)");
	ctx.fillStyle = shade;
	ctx.fillRect(CX - m.w - 4, m.top0 - 8, m.w * 2 + 8, 14);
	ctx.restore();
};
const SOLID_BEARDS = ["full", "goatee", "chinstrap", "soul"];
const drawMouth = (ctx, p, c) => {
	const m = mouthPaths(p);
	if (!SOLID_BEARDS.includes(p.beard)) {
		soft(ctx, ellipse(CX, m.chin + 5, m.w * 0.5, 3.4), rgba(c.cast, 0.6), 4);
	}
	if (m.opening) {
		drawTeeth(ctx, p, c, m);
	}
	fill(ctx, m.upper, rgba(mul(c.lip, 0.8)));
	fill(ctx, m.lower, rgba(c.lip));
	ctx.save();
	ctx.clip(m.lower);
	soft(
		ctx,
		ellipse(CX - 3, m.chin - (m.chin - m.bot0) * 0.45, m.w * 0.34, 2.2),
		rgba(mix(c.lip, WHITE, 0.3), 0.8),
		3,
	);
	ctx.restore();
	const ink = rgba(mix(c.line, BLACK, 0.3));
	if (m.opening) {
		line(ctx, m.mouthLine, ink, 1.2);
	} else {
		line(ctx, m.mouthLine, ink, 1.9);
	}
	m.corners.forEach(([x, y], i) => {
		const s = i === 0 ? -1 : 1;
		const tuck = new Path2D();
		tuck.moveTo(x - s * 2, y - 3.5);
		tuck.quadraticCurveTo(x + s * 3.5, y, x + s * 0.5, y + 5);
		line(ctx, tuck, rgba(c.line, smileOn(p, s) * 0.45), 1.3);
	});
};

const drawAgeLines = (ctx, p, c) => {
	const age = clamp((p.age - 26) / 42, 0, 1);
	const soften = p.female ? 0.4 : 1;
	const { yM, w, lift } = mouthShape(p);
	for (const s of [-1, 1]) {
		const pull = smileOn(p, s);
		const fold = new Path2D();
		fold.moveTo(CX + s * (p.noseW + 3), p.yN - 6);
		fold.quadraticCurveTo(
			CX + s * (w + 10 + pull * 4),
			p.yN + 10 - pull * 3,
			CX + s * (w + 7 + pull * 2),
			yM + 4 - lift(s) * 0.4,
		);
		soft(ctx, fold, rgba(c.cast, pull * 0.35), 5);
		line(
			ctx,
			fold,
			rgba(c.line, (0.06 + age * 0.45 + pull * 0.3) * soften),
			1.3,
		);
	}
	if (p.age < (p.female ? 50 : 38)) {
		return;
	}
	const rng = mulberry32(p.strandSeed + 5);
	for (let i = 0; i < 3; i++) {
		const y = p.browY - 22 - i * 12 + rng() * 3;
		const w = 30 + rng() * 12;
		const wrinkle = new Path2D();
		wrinkle.moveTo(CX - w, y + 1);
		wrinkle.quadraticCurveTo(CX, y - 2.5, CX + w, y + 1);
		line(
			ctx,
			wrinkle,
			rgba(c.line, clamp((p.age - 38) / 55, 0, 0.4) * soften),
			1.1,
		);
	}
};

const drawMarks = (ctx, p, c) => {
	const rng = mulberry32(p.strandSeed + 9);
	if (p.freckles) {
		for (let i = 0; i < 70; i++) {
			fill(
				ctx,
				ellipse(
					CX + gauss(rng) * p.hw * 0.4,
					p.yN - 22 + gauss(rng) * 14,
					1,
					1,
				),
				rgba(mix(p.skin, [150, 84, 50], 0.6), 0.5),
			);
		}
	}
	if (p.mole) {
		fill(ctx, ellipse(CX + p.mole[0], p.mole[1], 1.6, 1.6), rgba(c.line, 0.8));
	}
	if (p.role === "player" && mulberry32(p.strandSeed + 11)() < 0.07) {
		for (const s of [-1, 1]) {
			const bar = new Path2D();
			bar.roundRect(CX + s * p.eyeDx - 14, 257 + p.eyeLow + 9, 28, 7.5, 3.5);
			fill(ctx, bar, "rgba(22,22,24,0.9)");
		}
	}
};

// ---------- hair ----------
const hairGeometry = (p, half) => {
	const style = STYLES[p.style];
	const side = (y) => sideAt(half, y);
	const { hw, yT } = p;
	const drape = style.curtain;
	const burn = p.female ? 238 : 270;
	const sideburn = burn > 250;
	const fall = {
		x: hw + style.side + 4,
		inner: p.jaw + 3,
		y: p.yC + style.back,
	};
	const flip = (pts) => pts.map(([x, y]) => [2 * CX - x, y]);
	if (style.crown) {
		const edge = [
			R(side(yT + 52) - 9, yT + 52),
			R(side(210) - 13, 205),
			R(side(244) - 5, 244),
			R(side(burn) - 2, burn),
		];
		const out = [
			R(side(yT + 52) + style.side * 0.6, yT + 50),
			R(side(210) + style.side, 208),
			R(side(244) + style.side * 0.8, 244),
			R(side(burn) + 1, burn),
		];
		const right = [...out, ...edge.reverse()];
		return {
			regions: [spline(right), spline(flip(right))],
			outline: [],
			hl: yT + 40,
		};
	}
	const fringe = drape && p.fringe;
	const round = p.female ? 7 : 0;
	const hl = yT + (p.browY - yT) * (fringe ? 0.6 : p.hairline);
	const edge = drape
		? [
				R(0, hl),
				R(hw * 0.34, hl + (fringe ? 3 : 4)),
				R(hw * 0.62, hl + (fringe ? 10 : 20)),
				R(hw * 0.82, hl + (fringe ? 34 : 50)),
				R(side(250) - 7, 250),
				R(side(292) - 3, 292),
				R(side(p.jawY - 8) + 1, p.jawY - 8),
				R(fall.inner, p.jawY + 14),
				R(fall.inner + 1, fall.y - 26),
			]
		: [
				R(0, hl),
				R(hw * 0.36, hl - 1),
				R(hw * 0.62, hl + 5 + round - p.recede * 30),
				R(hw * 0.8, hl + 20 + round - p.recede * 16),
				R(hw * 0.9, hl + 44),
				...(sideburn ? [R(side(244) - 4, 244)] : []),
				R(side(burn) - 2.5, burn),
			];
	const t = style.top;
	const top = style.flat
		? [
				R(0, yT - t),
				R(hw * 0.5, yT - t),
				R(hw * 0.8, yT - t + 4),
				R(hw * 0.9 + style.side, yT + 30),
			]
		: [
				R(0, yT - t),
				R(hw * 0.3, yT + 2 - t),
				R(hw * 0.58 + style.side * 0.5, yT + 12 - t * 0.86),
				R(hw * 0.84 + style.side * 0.9, yT + 40 - t * 0.4),
			];
	// Long hair frames the face and falls straight to its length, so no strand ends on the cheek
	const lowOut = drape
		? [
				R(fall.x - 3, 250),
				R(fall.x + 1, 320),
				R(fall.x, fall.y - 34),
				R((fall.x + fall.inner) / 2 + 4, fall.y - 6),
			]
		: [
				...(sideburn ? [R(side(244) + style.side * 0.7, 244)] : []),
				R(side(burn) + 1, burn),
			];
	const out = [...top, R(side(205) + style.side, 205), ...lowOut];
	const right = [...out, ...edge.reverse()];
	const left = flip(right.slice(1, -1).reverse());
	return {
		regions: [spline([...right, ...left])],
		outline: [...flip(out.slice(1)).reverse(), ...out].filter(
			([, y]) => y < 246,
		),
		hl,
	};
};
const scallop = (ctx, pts, r, rng) => {
	for (let i = 1; i < pts.length; i++) {
		const [x0, y0] = pts[i - 1];
		const [x1, y1] = pts[i];
		const steps = Math.max(
			1,
			Math.round(Math.hypot(x1 - x0, y1 - y0) / (r * 1.2)),
		);
		for (let k = 0; k < steps; k++) {
			ctx.beginPath();
			ctx.arc(
				lerp(x0, x1, k / steps),
				lerp(y0, y1, k / steps),
				r * (0.8 + rng() * 0.45),
				0,
				Math.PI * 2,
			);
			ctx.fill();
		}
	}
};
const STRAIGHT = {
	swept: (p, u, hl, topY) => [
		CX + (u - 0.1) * p.hw,
		hl - 3,
		CX + (u + 0.42) * p.hw,
		topY + 10 + Math.abs(u + 0.2) * 20,
		-8,
	],
	back: (p, u, hl, topY) => [
		CX + u * p.hw * 0.95,
		hl - 3 + u * u * 18,
		CX + u * p.hw * 0.8,
		topY + 6 + u * u * 26,
		Math.sign(u) * 4,
	],
	forward: (p, u, hl, topY) => [
		CX + u * p.hw * 0.95,
		hl - 3 + u * u * 18,
		CX + u * p.hw * 0.8,
		topY + 6 + u * u * 26,
		Math.sign(u) * 4,
	],
	short: (p, u, hl) => [
		CX + u * p.hw * 0.9,
		hl - 2 + u * u * 14,
		CX + u * p.hw * 0.98,
		hl - 15 + u * u * 14,
		0,
	],
	long: (p, u, hl, topY) => [
		CX + Math.sign(u) * 4,
		topY + 6,
		CX + Math.sign(u) * p.hw * (0.5 + Math.abs(u) * 0.7),
		p.yT + 40 + Math.abs(u) * 120,
		-Math.sign(u) * 14,
	],
};
const hairDetail = (h, p, c, style, geo, rng) => {
	const { hw, yT } = p;
	const topY = yT - style.top;
	const light = rgba(c.hairLight);
	h.lineCap = "round";
	h.strokeStyle = light;
	if (style.kind === "curl") {
		h.lineWidth = 2.4;
		h.strokeStyle = rgba(c.hairLight, 0.75);
		for (let i = 0; i < 16; i++) {
			const a = rng() * Math.PI * 2;
			h.beginPath();
			h.arc(
				CX + (rng() * 2 - 1.2) * hw * 0.8,
				lerp(topY + 4, geo.hl - 4, rng()),
				3 + rng() * 2.5,
				a,
				a + 3 + rng(),
			);
			h.stroke();
		}
	} else if (style.kind === "twist") {
		if (style.curtain) {
			const bottom = p.yC + style.back;
			for (const s of [-1, 1]) {
				for (let x = p.jaw - 6; x < hw + style.side + 6; x += 9) {
					const part = new Path2D();
					part.moveTo(CX + s * x, 236);
					part.lineTo(CX + s * (x + 1.5), bottom);
					line(h, part, rgba(mix(p.hair, BLACK, 0.5)), 1.8);
				}
			}
			h.strokeStyle = light;
			h.lineCap = "round";
		}
		h.lineWidth = 3.4;
		for (let i = 0; i < 26; i++) {
			const x = CX + (rng() * 2 - 1.15) * hw * 0.85;
			const y = lerp(topY + 4, geo.hl - 8, rng());
			h.beginPath();
			h.moveTo(x, y);
			h.lineTo(x + (rng() - 0.5) * 3, y + 7);
			h.stroke();
		}
	} else if (style.kind === "wave") {
		h.lineWidth = 1.8;
		h.strokeStyle = rgba(c.hairLight, 0.7);
		for (let r = 14; r < 130; r += 10) {
			h.beginPath();
			h.arc(CX, yT + 58, r, 0, Math.PI * 2);
			h.stroke();
		}
	} else if (style.kind === "rows") {
		for (let i = -6; i <= 6; i++) {
			const part = new Path2D();
			part.moveTo(CX + i * hw * 0.17, geo.hl + Math.abs(i) * 5 + 30);
			part.quadraticCurveTo(
				CX + i * hw * 0.15,
				yT + 30,
				CX + i * hw * 0.07,
				yT - 8,
			);
			line(h, part, rgba(mix(p.skin, BLACK, 0.3)), 1.7);
		}
	} else if (STRAIGHT[style.kind]) {
		for (let i = 0; i < 5; i++) {
			const u = lerp(-0.62, 0.5, i / 4) + (rng() - 0.5) * 0.1;
			const [x0, y0, x1, y1, bulge] = STRAIGHT[style.kind](p, u, geo.hl, topY);
			fill(
				h,
				lens(
					x0,
					y0,
					x1,
					y1,
					bulge,
					style.kind === "short" ? 1.6 : 3 + rng() * 2.4,
				),
				u < 0.2 ? light : rgba(mix(p.hair, BLACK, 0.5)),
			);
		}
	}
};
const drawBun = (ctx, p, c) => {
	const bun = ellipse(CX, p.yT - 15, 30, 25);
	fill(ctx, bun, rgba(p.hair));
	ctx.save();
	ctx.clip(bun);
	fill(
		ctx,
		poly([
			[CX + 8, p.yT - 60],
			[CX + 60, p.yT - 60],
			[CX + 60, p.yT + 20],
			[CX + 14, p.yT + 20],
		]),
		rgba(c.hairDark),
	);
	ctx.restore();
};
const drawTail = (ctx, p, c) => {
	const s = p.strandSeed % 2 ? 1 : -1;
	const { hw, yC } = p;
	fill(
		ctx,
		spline([
			R(s * hw * 0.45, 300),
			R(s * hw * 0.95, 318),
			R(s * (hw + 8), yC - 10),
			R(s * (hw + 2), yC + 50),
			R(s * hw * 0.7, yC + 74),
			R(s * hw * 0.5, yC + 30),
		]),
		rgba(s > 0 ? c.hairDark : p.hair),
	);
};
const drawBackHair = (ctx, p, c) => {
	const style = STYLES[p.style];
	if (style.bun) {
		drawBun(ctx, p, c);
	}
	if (style.tail) {
		drawTail(ctx, p, c);
	}
	if (!style.back) {
		return;
	}
	const rng = mulberry32(p.strandSeed + 7);
	const w = p.hw + style.side + 4;
	const bottom = p.yC + style.back;
	fill(
		ctx,
		spline(
			mirror([
				R(0, p.yT + 10),
				R(w * 0.8, p.yT + 50),
				R(w, 230),
				R(w + 5, 320),
				R(w + 2, bottom - 30),
				R(w * 0.7, bottom),
				R(0, bottom + 4),
			]),
		),
		rgba(c.hairDark),
	);
	if (style.wavy) {
		ctx.fillStyle = rgba(c.hairDark);
		for (const s of [-1, 1]) {
			for (let y = 296; y < bottom - 8; y += 24) {
				ctx.beginPath();
				ctx.arc(CX + s * (w + 4), y, 11 + rng() * 4, 0, Math.PI * 2);
				ctx.fill();
			}
		}
	}
	if (style.kind !== "twist") {
		return;
	}
	ctx.lineCap = "round";
	ctx.lineWidth = 9;
	for (let x = -w - 2; x <= w + 2; x += 10.5) {
		ctx.strokeStyle = rgba(rng() < 0.5 ? p.hair : mix(p.hair, BLACK, 0.45));
		ctx.beginPath();
		ctx.moveTo(CX + x * 0.96, 216);
		ctx.lineTo(CX + x + (rng() - 0.5) * 5, bottom - rng() * 22);
		ctx.stroke();
	}
};
const drawHair = (ctx, p, c, half, head) => {
	const style = STYLES[p.style];
	if (style.kind === "none") {
		return;
	}
	const rng = mulberry32(p.strandSeed);
	const geo = hairGeometry(p, half);
	const h = layer(ctx);
	h.fillStyle = rgba(p.hair);
	for (const region of geo.regions) {
		h.fill(region);
	}
	if (["curl", "twist"].includes(style.kind)) {
		scallop(h, geo.outline, style.top > 20 ? 9 : 6, rng);
	}
	h.globalCompositeOperation = "source-atop";
	fill(
		h,
		poly([
			[CX + p.hw * 0.42, p.yT - style.top - 80],
			[CX + p.hw * 0.58, p.yT + 10],
			[CX + p.hw * 0.66, 640],
			[CX + p.hw + 120, 640],
			[CX + p.hw + 120, p.yT - style.top - 80],
		]),
		rgba(c.hairDark),
	);
	hairDetail(h, p, c, style, geo, rng);
	if (style.fade) {
		for (const s of [-1, 1]) {
			fill(
				h,
				poly([
					[CX + s * p.hw * 0.6, p.yT + 76],
					[CX + s * (p.hw + 60), p.yT + 46],
					[CX + s * (p.hw + 60), 300],
					[CX + s * p.hw * 0.6, 300],
				]),
				rgba(s > 0 ? c.shadow : c.base, 0.62 * style.fade),
			);
		}
	}
	h.globalCompositeOperation = "source-over";
	if (p.ink && !["curl", "twist"].includes(style.kind)) {
		for (const region of geo.regions) {
			line(h, region, rgba(mix(p.hair, BLACK, 0.6)), INK_W);
		}
	}
	if (style.top >= 8) {
		ctx.save();
		ctx.clip(head);
		ctx.translate(0, 6);
		for (const region of geo.regions) {
			fill(ctx, region, rgba(c.shadow));
		}
		ctx.restore();
	}
	ctx.save();
	ctx.globalAlpha = style.dense;
	stamp(ctx, h);
	ctx.restore();
};

const BEARDS = {
	shadow: { alpha: 0.1 },
	stubble: { alpha: 0.2 },
	full: { long: 1 },
	goatee: { long: 0.6 },
	chinstrap: { long: 0.3 },
	mustache: { long: 0 },
	soul: { long: 0.4 },
};
const beardRegion = (p, half) => {
	const { yN, yC, noseW, mouthW, hw, jaw, jawY, chinW } = p;
	const yM = yN + p.mouthGap;
	const def = BEARDS[p.beard];
	const drop = (def.long ?? 0) * p.beardLen;
	const sb = sideAt(half, 272);
	if (p.beard === "mustache") {
		return spline([
			R(-mouthW - 7, yM + 1),
			R(-noseW - 2, yN + 5),
			R(0, yN + 8),
			R(noseW + 2, yN + 5),
			R(mouthW + 7, yM + 1),
			R(mouthW * 0.5, yM - p.upper + 2),
			R(0, yM - p.upper * 0.5),
			R(-mouthW * 0.5, yM - p.upper + 2),
		]);
	}
	if (p.beard === "goatee") {
		return spline(
			mirror([
				R(0, yN + 9),
				R(noseW + 3, yN + 6),
				R(mouthW + 9, yM - 7),
				R(mouthW + 10, yM + 15),
				R(chinW + 5, yC + drop * 0.4 - 6),
				R(0, yC + 2 + drop * 0.8),
			]),
		);
	}
	if (p.beard === "soul") {
		return spline(
			mirror([
				R(0, yM + p.lower + 4),
				R(chinW * 0.3, yM + p.lower + 8),
				R(chinW * 0.5, yC - 12),
				R(chinW * 0.36, yC + drop * 0.5 - 3),
				R(0, yC + drop * 0.6),
			]),
		);
	}
	const cheek = lerp(yN - 6, yN + 14, mulberry32(p.strandSeed + 2)());
	const pad = def.alpha ? 14 : 2;
	return spline(
		mirror([
			R(0, yN + 9),
			R(noseW + 4, yN + 6),
			R(mouthW + 15, yM - 11),
			R(hw * 0.8, cheek),
			R(sb - 1, 272),
			R(sideAt(half, 300) + pad, 300),
			R(jaw + pad + drop * 0.1, jawY),
			R(jawMid(p) + pad + drop * 0.2, (jawY + yC) / 2 + 3 + drop * 0.4),
			R(chinW + pad, yC - 7 + drop * 0.8 + pad * 0.5),
			R(0, yC + pad + drop),
		]),
	);
};
const paintBeard = (ctx, p, c, half, head) => {
	const def = BEARDS[p.beard];
	const region = beardRegion(p, half);
	const b = layer(ctx);
	fill(b, region, rgba(mix(p.hair, BLACK, 0.1)));
	if (p.beard === "chinstrap") {
		b.globalCompositeOperation = "destination-out";
		fill(
			b,
			ellipse(CX, p.yN + p.mouthGap - 16, p.hw * 0.62, (p.yC - p.yN) * 0.56),
			"#000",
		);
	}
	b.globalCompositeOperation = "source-atop";
	fill(b, shadePlane(p), rgba(c.hairDark));
	ctx.save();
	if (def.alpha) {
		ctx.clip(head);
	}
	ctx.globalAlpha = def.alpha ?? 1;
	stamp(ctx, b);
	ctx.restore();
};
const drawBeard = (ctx, p, c, half, head) => {
	if (p.beard === "none") {
		return;
	}
	if (p.underStubble && ["goatee", "mustache", "soul"].includes(p.beard)) {
		paintBeard(ctx, { ...p, beard: "shadow" }, c, half, head);
	}
	paintBeard(ctx, p, c, half, head);
};

const drawGlasses = (ctx, p) => {
	if (!p.glasses) {
		return;
	}
	const yE = 258;
	const w = p.eyeW * 0.5 + 10;
	const hgt = p.glasses.round ? 15 : 12.5;
	const color = rgba(p.glasses.frame);
	for (const s of [-1, 1]) {
		const rim = new Path2D();
		rim.roundRect(
			CX + s * p.eyeDx - w,
			yE - hgt,
			w * 2,
			hgt * 2,
			p.glasses.round ? 13 : 6,
		);
		fill(ctx, rim, "rgba(255,255,255,0.14)");
		ctx.save();
		ctx.clip(rim);
		fill(
			ctx,
			poly([
				[CX + s * p.eyeDx - w + 4, yE + hgt],
				[CX + s * p.eyeDx - w + 16, yE + hgt],
				[CX + s * p.eyeDx - w + 30, yE - hgt],
				[CX + s * p.eyeDx - w + 18, yE - hgt],
			]),
			"rgba(255,255,255,0.22)",
		);
		ctx.restore();
		line(ctx, rim, color, p.glasses.thick + 0.6);
		const arm = new Path2D();
		arm.moveTo(CX + s * (p.eyeDx + w), yE - 4);
		arm.lineTo(CX + s * (p.hw + 3), yE - 7);
		line(ctx, arm, color, p.glasses.thick + 0.6);
	}
	const bridge = new Path2D();
	bridge.moveTo(CX - p.eyeDx + w, yE - 3);
	bridge.quadraticCurveTo(CX, yE - 9, CX + p.eyeDx - w, yE - 3);
	line(ctx, bridge, color, p.glasses.thick + 0.6);
};
const drawHeadband = (ctx, p, head) => {
	if (!p.headband) {
		return;
	}
	const y = p.yT + (p.browY - p.yT) * 0.5;
	const band = new Path2D();
	band.moveTo(CX - p.hw - 8, y + 11);
	band.quadraticCurveTo(CX, y - 9, CX + p.hw + 8, y + 11);
	ctx.save();
	ctx.clip(head);
	ctx.lineCap = "butt";
	ctx.strokeStyle = rgba(p.headband);
	ctx.lineWidth = 17;
	ctx.stroke(band);
	ctx.clip(shadePlane(p));
	ctx.strokeStyle = rgba(mul(p.headband, 0.78));
	ctx.stroke(band);
	ctx.restore();
};

// ---------- numerals ----------
const DIGIT = (() => {
	const a = 0.16;
	const [l, r, t, m, b] = [a, 1 - a, a, 0.8, 1.6 - a];
	return {
		0: [
			{
				pts: [
					[l, t],
					[r, t],
					[r, b],
					[l, b],
				],
				closed: true,
			},
		],
		1: [
			{
				pts: [
					[0.24, 0.5],
					[0.58, t],
					[0.58, b],
				],
			},
			{
				pts: [
					[0.3, b],
					[0.86, b],
				],
				butt: true,
			},
		],
		2: [
			{
				pts: [
					[l, 0.48],
					[l, t],
					[r, t],
					[r, m],
					[l, m],
					[l, b],
					[r, b],
				],
			},
		],
		3: [
			{
				pts: [
					[l, 0.44],
					[l, t],
					[r, t],
					[r, b],
					[l, b],
					[l, 1.16],
				],
			},
			{
				pts: [
					[0.46, m],
					[r, m],
				],
				butt: true,
			},
		],
		4: [
			{
				pts: [
					[0.7, b],
					[0.7, t],
					[l, 1.02],
					[r, 1.02],
				],
			},
		],
		5: [
			{
				pts: [
					[r, t],
					[l, t],
					[l, m],
					[r, m],
					[r, b],
					[l, b],
					[l, 1.16],
				],
			},
		],
		6: [
			{
				pts: [
					[r, 0.44],
					[r, t],
					[l, t],
					[l, b],
					[r, b],
					[r, m],
					[l, m],
				],
			},
		],
		7: [
			{
				pts: [
					[l, 0.44],
					[l, t],
					[r, t],
					[r, 0.52],
					[0.44, b],
				],
			},
		],
		8: [
			{
				pts: [
					[l, t],
					[r, t],
					[r, b],
					[l, b],
				],
				closed: true,
			},
			{
				pts: [
					[l, m],
					[r, m],
				],
				butt: true,
			},
		],
		9: [
			{
				pts: [
					[l, 1.16],
					[l, b],
					[r, b],
					[r, t],
					[l, t],
					[l, m],
					[r, m],
				],
			},
		],
	};
})();
const strokeDigit = (ctx, digit, width, color) => {
	ctx.strokeStyle = color;
	ctx.lineWidth = width;
	ctx.lineJoin = "bevel";
	for (const part of DIGIT[digit]) {
		ctx.lineCap = part.butt ? "butt" : "square";
		ctx.beginPath();
		part.pts.forEach(([x, y], i) =>
			i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y),
		);
		if (part.closed) {
			ctx.closePath();
		}
		ctx.stroke();
	}
};
const drawNumber = (
	ctx,
	value,
	x,
	top,
	height,
	fill,
	outline,
	outlineWidth,
) => {
	const digits = String(value).split("");
	const unit = height / 1.6;
	const gap = 0.22;
	const total = digits.length + (digits.length - 1) * gap;
	ctx.save();
	ctx.translate(x - (total * unit) / 2, top);
	ctx.scale(unit, unit);
	for (const pass of [0, 1]) {
		digits.forEach((d, i) => {
			ctx.save();
			ctx.translate(i * (1 + gap), 0);
			strokeDigit(
				ctx,
				d,
				pass === 0 ? 0.32 + (outlineWidth * 2) / unit : 0.32,
				pass === 0 ? outline : fill,
			);
			ctx.restore();
		});
	}
	ctx.restore();
};

// ---------- body ----------
const neckPath = (frame, top) => {
	const n = frame.neck;
	const neck = new Path2D();
	neck.moveTo(CX - n, top);
	neck.lineTo(CX + n, top);
	neck.quadraticCurveTo(
		CX + n + 2,
		frame.collar - 24,
		CX + n + 34,
		frame.collar + 16,
	);
	neck.lineTo(CX + n + 34, frame.collar + 90);
	neck.lineTo(CX - n - 34, frame.collar + 90);
	neck.lineTo(CX - n - 34, frame.collar + 16);
	neck.quadraticCurveTo(CX - n - 2, frame.collar - 24, CX - n, top);
	return neck;
};
const drawNeck = (ctx, p, c, frame, head, inHead, shape = neckPath) => {
	const neck = shape(frame, frame.y(p.jawY - 30));
	fill(ctx, neck, rgba(c.base));
	ctx.save();
	ctx.clip(neck);
	fill(
		ctx,
		poly([
			[CX + frame.neck * 0.42, 0],
			[CX + 300, 0],
			[CX + 300, 620],
			[CX + frame.neck * 0.3, 620],
		]),
		rgba(c.shadow),
	);
	inHead(() => {
		ctx.translate(2, 17);
		fill(ctx, head, rgba(c.cast));
	});
	for (const s of [-1, 1]) {
		const cord = new Path2D();
		cord.moveTo(CX + s * frame.neck * 0.8, frame.chin - 6);
		cord.quadraticCurveTo(
			CX + s * frame.neck * 0.45,
			frame.collar - 8,
			CX + s * 9,
			frame.collar + 30,
		);
		line(ctx, cord, rgba(c.cast, 0.75), 1.6);
	}
	ctx.restore();
	if (p.ink) {
		line(ctx, neck, rgba(c.line), INK_W);
	}
};

// The bust ends inside the canvas on both sides, so a portrait needs no backdrop behind it
const SHOULDERS = {
	player: { male: 186, female: 166 },
	gm: { male: 184, female: 158 },
	owner: { male: 184, female: 158 },
	coach: { male: 176, female: 152 },
};
const shoulderHalf = (p) => SHOULDERS[p.role][p.female ? "female" : "male"];
const shoulderTop = (path, s, n, y, w, lift = 17, drop = 14) => {
	path.bezierCurveTo(
		CX + s * (n + 34),
		y - lift,
		CX + s * w * 0.72,
		y - lift + 9,
		CX + s * w * 0.86,
		y + drop,
	);
};
const shoulderOut = (path, s, n, y, w, lift = 17, drop = 14) => {
	shoulderTop(path, s, n, y, w, lift, drop);
	path.bezierCurveTo(
		CX + s * w * 0.97,
		y + drop + 12,
		CX + s * w,
		y + drop + 48,
		CX + s * w,
		y + drop + 106,
	);
};
const shoulderIn = (path, s, n, y, w) => {
	path.bezierCurveTo(
		CX + s * w,
		y + 62,
		CX + s * w * 0.97,
		y + 26,
		CX + s * w * 0.86,
		y + 14,
	);
	path.bezierCurveTo(
		CX + s * w * 0.72,
		y - 8,
		CX + s * (n + 34),
		y - 17,
		CX + s * n,
		y,
	);
};

const farFrom = (a, b) =>
	Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 150;
const drawJersey = (ctx, p, frame) => {
	const [base, trim, accent] = p.team;
	const dark = mix(mul(base, 0.74), [8, 14, 44], 0.14);
	const n = frame.neck + 6;
	const y = frame.collar;
	const vee = y + 48;
	const w = shoulderHalf(p);
	const body = new Path2D();
	body.moveTo(CX - n, y);
	body.lineTo(CX, vee);
	body.lineTo(CX + n, y);
	shoulderOut(body, 1, n, y, w);
	body.lineTo(CX + w, 620);
	body.lineTo(CX - w, 620);
	body.lineTo(CX - w, y + 120);
	shoulderIn(body, -1, n, y, w);
	fill(ctx, body, rgba(base));
	ctx.save();
	ctx.clip(body);
	const yoke = new Path2D();
	for (const s of [-1, 1]) {
		yoke.moveTo(CX + s * n, y);
		shoulderTop(yoke, s, n, y, w);
	}
	ctx.lineCap = "butt";
	line(ctx, yoke, rgba(mix(base, WHITE, 0.12)), 16);
	fill(
		ctx,
		poly([
			[CX + w * 0.8, y - 60],
			[CX + w * 0.71, y + 80],
			[CX + w * 0.8, 620],
			[CX + w + 60, 620],
			[CX + w + 60, y - 60],
		]),
		rgba(dark),
	);
	if (p.stripes) {
		for (const s of [-1, 1]) {
			for (const [k, color] of [
				[0, trim],
				[1, accent],
			]) {
				const stripe = new Path2D();
				stripe.moveTo(CX + s * (w * 0.78 + k * 14), y - 30);
				stripe.quadraticCurveTo(
					CX + s * (w * 0.92 + k * 14),
					y + 30,
					CX + s * (w * 0.87 + k * 14),
					y + 130,
				);
				ctx.lineCap = "butt";
				line(ctx, stripe, rgba(s > 0 ? mul(color, 0.82) : color), 10);
			}
		}
	}
	for (const s of [-1, 1]) {
		const seam = new Path2D();
		seam.moveTo(CX + s * (n + 8), y + 4);
		seam.quadraticCurveTo(CX + s * w * 0.63, y + 46, CX + s * w * 0.9, y + 140);
		line(ctx, seam, rgba(mul(base, 0.6), 0.55), 1.4);
	}
	const outline = farFrom(trim, accent) ? trim : mul(base, 0.5);
	if (p.number !== undefined) {
		drawNumber(
			ctx,
			p.number,
			CX,
			y + 112,
			104,
			rgba(accent),
			rgba(outline),
			3.5,
		);
	}
	ctx.restore();
	const band = new Path2D();
	band.moveTo(CX - n - 1, y - 1);
	band.lineTo(CX, vee);
	band.lineTo(CX + n + 1, y - 1);
	ctx.lineJoin = "miter";
	ctx.lineCap = "butt";
	const collar = farFrom(trim, base) ? trim : accent;
	ctx.strokeStyle = rgba(collar);
	ctx.lineWidth = 13;
	ctx.stroke(band);
	ctx.strokeStyle = rgba(base);
	ctx.lineWidth = 3;
	ctx.stroke(band);
	if (p.ink) {
		line(ctx, body, rgba(mul(base, 0.4)), INK_W);
	}
};

// A kit is a rendered jersey from a sprite, and its geometry is measured in the sprite's own pixels by the sprite builder
const KIT = {
	scale: 1.85,
	// The share of the collar opening a neck may fill above the collar
	neckShare: 0.86,
	neckFlare: 22,
	neckDepth: 90,
	// Above the canvas collar line, so the jersey's shoulders sit where the vector jersey's do
	lift: 14,
	numberOutline: 2.2,
	// A close bust, from the hair down to the number, so only the start of the arms shows
	zoom: 1,
	rise: 36,
	// The geometry's band of plain torso above the hem repeats below it, so the jersey runs past the frame for any neck length
	torsoRepeats: 3,
};
const ARM_BULGE = 1;
const ARM_ELBOW_IN = 9;
const kitPoint = (frame, g, s, d, y) => [
	CX + s * d * KIT.scale,
	frame.collar - KIT.lift + (y - g.openingTop) * KIT.scale,
];
const armPath = (frame, g, s) => {
	const ARM = g.arm;
	const at = (d, y) => kitPoint(frame, g, s, d, y);
	const [ox, oy] = at(ARM.outer, ARM.cuffOuterY - 12);
	const [ix, iy] = at(ARM.inner, ARM.cuffInnerY - 12);
	const [bx, by] = at(ARM.outer + ARM_BULGE, ARM.cuffOuterY + 40);
	const [ex, ey] = at(ARM.outer - ARM_ELBOW_IN, ARM.cuffOuterY + 150);
	const [jx, jy] = at(ARM.inner - 4, ARM.cuffOuterY + 150);
	const path = new Path2D();
	path.moveTo(ox, oy);
	path.quadraticCurveTo(bx, by, ex, ey);
	path.lineTo(jx, jy);
	path.lineTo(ix, iy);
	path.closePath();
	return path;
};
const drawArm = (ctx, p, c, frame, g, s) => {
	const ARM = g.arm;
	const arm = armPath(frame, g, s);
	fill(ctx, arm, rgba(c.base));
	ctx.save();
	ctx.clip(arm);
	// The key light comes from the viewer's left, as on the face
	const [midX] = kitPoint(frame, g, s, (ARM.outer + ARM.inner) / 2, 0);
	const shadeFrom = s > 0 ? midX - 14 : midX + 8;
	fill(
		ctx,
		poly([
			[shadeFrom, 0],
			[CX + s * 400, 0],
			[CX + s * 400, 700],
			[shadeFrom + s * 6, 700],
		]),
		rgba(c.shadow),
	);
	const [, cuffY] = kitPoint(frame, g, s, 0, ARM.cuffOuterY);
	const sleeveShadow = ctx.createLinearGradient(0, cuffY, 0, cuffY + 70);
	sleeveShadow.addColorStop(0, rgba(c.cast, 0.85));
	sleeveShadow.addColorStop(1, rgba(c.cast, 0));
	ctx.fillStyle = sleeveShadow;
	ctx.fillRect(CX - 400, cuffY - 20, 800, 90);
	const [bx, by] = kitPoint(frame, g, s, ARM.outer - 16, ARM.cuffOuterY + 46);
	const [ex, ey] = kitPoint(frame, g, s, ARM.outer - 20, ARM.cuffOuterY + 130);
	const biceps = new Path2D();
	biceps.moveTo(bx, by);
	biceps.quadraticCurveTo(bx - s * 10, (by + ey) / 2, ex, ey);
	line(ctx, biceps, rgba(c.cast, 0.6), 1.6);
	ctx.restore();
	if (p.ink) {
		line(ctx, arm, rgba(c.line), INK_W);
	}
};
// The real jersey's shoulders slope away from the collar, so this neck drops straight from the jaw and widens only to fill the collar opening, where the drawn jersey's shoulders hide a trapezius
const kitNeckPath = (g) => (frame, top) => {
	const opening = g.openingHalf * KIT.scale;
	const n = Math.min(frame.neck, opening * KIT.neckShare);
	const [, collarTop] = kitPoint(frame, g, 1, 0, g.openingTop);
	const flareFrom = collarTop - KIT.neckFlare;
	const bottom = collarTop + KIT.neckDepth;
	const neck = new Path2D();
	neck.moveTo(CX - n, top);
	neck.lineTo(CX + n, top);
	neck.lineTo(CX + n, flareFrom);
	neck.quadraticCurveTo(CX + n, collarTop, CX + opening, collarTop + 6);
	neck.lineTo(CX + opening, bottom);
	neck.lineTo(CX - opening, bottom);
	neck.lineTo(CX - opening, collarTop + 6);
	neck.quadraticCurveTo(CX - n, collarTop, CX - n, flareFrom);
	neck.closePath();
	return neck;
};
// Around a logo, in the print color, so a logo keeps its edge on cloth of its own color
const LOGO_HALO = 1.2;
const HALO_STEPS = 16;
const silhouettes = new WeakMap();
const silhouette = (image, color) => {
	const byColor = silhouettes.get(image) ?? new Map();
	silhouettes.set(image, byColor);
	const cached = byColor.get(color);
	if (cached) {
		return cached;
	}
	const canvas = document.createElement("canvas");
	canvas.width = image.naturalWidth || 1;
	canvas.height = image.naturalHeight || 1;
	const tint = canvas.getContext("2d");
	tint.drawImage(image, 0, 0);
	tint.globalCompositeOperation = "source-in";
	tint.fillStyle = color;
	tint.fillRect(0, 0, canvas.width, canvas.height);
	byColor.set(color, canvas);
	return canvas;
};
const drawHaloedLogo = (ctx, image, x, y, box, radius, color) => {
	const halo = silhouette(image, color);
	for (let i = 0; i < HALO_STEPS; i++) {
		const angle = (i / HALO_STEPS) * Math.PI * 2;
		drawLogo(
			ctx,
			halo,
			x + Math.cos(angle) * radius,
			y + Math.sin(angle) * radius,
			box,
		);
	}
	drawLogo(ctx, image, x, y, box);
};
const drawConference = (ctx, frame, g, { conference, conferenceAt }, color) => {
	const [x, y] = kitPoint(frame, g, 1, conferenceAt.x, conferenceAt.y);
	const scale =
		Math.min(
			conferenceAt.width / conference.naturalWidth,
			conferenceAt.height / conference.naturalHeight,
		) * KIT.scale;
	const w = conference.naturalWidth * scale;
	const h = conference.naturalHeight * scale;
	ctx.drawImage(silhouette(conference, color), x - w / 2, y - h / 2, w, h);
};
const drawChestMarks = (ctx, frame, g, marks, color) => {
	const { brandAt, logoAt, outfitter } = marks;
	const [bx, by] = kitPoint(frame, g, 1, brandAt.x, brandAt.y);
	const size = brandAt.scale * KIT.scale;
	const { width, height } = outfitter.fit;
	drawOutfitter(ctx, outfitter, bx, by, width * size, height * size, color);
	if (marks.conference) {
		drawConference(ctx, frame, g, marks, color);
	}
	if (marks.logo) {
		const [lx, ly] = kitPoint(frame, g, 1, logoAt.x, logoAt.y);
		drawHaloedLogo(
			ctx,
			marks.logo,
			lx,
			ly,
			logoAt.size * KIT.scale,
			LOGO_HALO * KIT.scale,
			color,
		);
	}
};
const drawKit = (ctx, p, c, frame, kit) => {
	const g = kit.geometry;
	for (const s of [-1, 1]) {
		drawArm(ctx, p, c, frame, g, s);
	}
	const [sx, sy, sw, sh] = kit.cell;
	const res = kit.resolution;
	const [x, y] = kitPoint(frame, g, -1, g.axisX, 0);
	const band = g.torsoBottom - g.torsoTop;
	const width = (sw / res) * KIT.scale;
	for (let i = 1; i <= KIT.torsoRepeats; i++) {
		ctx.drawImage(
			kit.image,
			sx,
			sy + g.torsoTop * res,
			sw,
			band * res,
			x,
			y + (g.torsoTop + i * band) * KIT.scale,
			width,
			band * KIT.scale,
		);
	}
	ctx.drawImage(kit.image, sx, sy, sw, sh, x, y, width, (sh / res) * KIT.scale);
	if (kit.marks) {
		drawChestMarks(ctx, frame, g, kit.marks, rgba(hexToRgb(kit.numberFill)));
	}
	if (p.number !== undefined) {
		const [, top] = kitPoint(frame, g, 1, 0, g.numberTop);
		drawNumber(
			ctx,
			p.number,
			CX,
			top,
			g.numberHeight * KIT.scale,
			rgba(hexToRgb(kit.numberFill)),
			rgba(hexToRgb(kit.numberOutline)),
			KIT.numberOutline,
		);
	}
};

const drawTie = (ctx, p, knot) => {
	const tie = p.tie ?? p.team[0];
	const tieStripe = p.tieAccent ?? p.team[1];
	const blade = poly([
		[CX - 9, knot + 18],
		[CX + 9, knot + 18],
		[CX + 24, 620],
		[CX - 24, 620],
	]);
	fill(ctx, blade, rgba(tie));
	ctx.save();
	ctx.clip(blade);
	if (p.tieStripe) {
		ctx.lineCap = "butt";
		for (let sy = knot; sy < 660; sy += 26) {
			const stripe = new Path2D();
			stripe.moveTo(CX - 40, sy);
			stripe.lineTo(CX + 40, sy + 40);
			line(ctx, stripe, rgba(tieStripe), 6.5);
		}
	}
	fill(
		ctx,
		poly([
			[CX + 1, knot],
			[CX + 40, knot],
			[CX + 40, 620],
			[CX + 3, 620],
		]),
		"rgba(0,0,0,0.18)",
	);
	ctx.restore();
};
const drawShirtCollar = (ctx, p, n, y, knot, withKnot = true) => {
	for (const s of [-1, 1]) {
		const leaf = poly([
			[CX + s * (n + 8), y - 12],
			[CX + s * 2, knot + 4],
			[CX + s * 24, knot + 22],
			[CX + s * (n + 14), y + 10],
		]);
		fill(ctx, leaf, rgba(mul(p.shirt, s > 0 ? 0.93 : 1)));
		line(ctx, leaf, "rgba(40,50,70,0.28)", 1);
	}
	if (!withKnot) {
		return;
	}
	fill(
		ctx,
		poly([
			[CX - 12, knot + 2],
			[CX + 12, knot + 2],
			[CX + 9, knot + 22],
			[CX - 9, knot + 22],
		]),
		rgba(mul(p.tie ?? p.team[0], 0.8)),
	);
};
const lapelPoints = (p, s, n, y) =>
	p.female
		? [
				[CX + s * (n + 5), y - 16],
				[CX + s * (n + 30), y + 16],
				[CX + s * 64, y + 124],
				[CX + s * 10, 600],
			]
		: [
				[CX + s * (n + 5), y - 16],
				[CX + s * (n + 40), y + 18],
				[CX + s * 92, y + 96],
				[CX + s * 72, y + 108],
				[CX + s * 80, y + 122],
				[CX + s * 10, 600],
			];
const drawJacket = (ctx, p, n, y) => {
	const w = shoulderHalf(p);
	for (const s of [-1, 1]) {
		const jacket = new Path2D();
		jacket.moveTo(CX + s * (n + 5), y - 16);
		shoulderOut(jacket, s, n + 5, y - 16, w, -4, 30);
		jacket.lineTo(CX + s * w, 620);
		jacket.lineTo(CX + s * 10, 620);
		jacket.lineTo(CX + s * 10, 600);
		jacket.closePath();
		fill(ctx, jacket, rgba(mul(p.suit, s > 0 ? 0.78 : 1)));
		if (p.ink) {
			line(ctx, jacket, rgba(mul(p.suit, 0.4)), INK_W);
		}
		const lapel = poly(lapelPoints(p, s, n, y));
		fill(ctx, lapel, rgba(mul(p.suit, s > 0 ? 1.04 : 1.3)));
		line(ctx, lapel, rgba(mul(p.suit, 0.5)), 1.2);
	}
};
const drawSuit = (ctx, p, frame) => {
	const n = frame.neck + 3;
	const y = frame.collar;
	const open = p.openCollar === true;
	const knot = y + (open ? 16 : 36);
	const shirt = poly([
		[CX - n - 8, y - 12],
		[CX, knot + 6],
		[CX + n + 8, y - 12],
		[CX + 74, 620],
		[CX - 74, 620],
	]);
	fill(ctx, shirt, rgba(p.shirt));
	ctx.save();
	ctx.clip(shirt);
	fill(
		ctx,
		poly([
			[CX + 4, y - 20],
			[CX + 90, y - 20],
			[CX + 90, 620],
			[CX + 12, 620],
		]),
		rgba(mul(p.shirt, 0.9)),
	);
	ctx.restore();
	if (!p.female) {
		if (!open) {
			drawTie(ctx, p, knot);
		}
		drawShirtCollar(ctx, p, n, y, knot, !open);
	}
	drawJacket(ctx, p, n, y);
};

// ---------- coaching apparel, cut in the team's colors ----------
const CARD = [238, 238, 242];
const CONTRAST = 120;
const DARK_GARMENT = 80;
const lumaOf = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
const distanceOf = (a, b) =>
	Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
const contrasting = (garment, options) =>
	options.find((c) => distanceOf(c, garment) >= CONTRAST) ??
	(lumaOf(garment) > 140 ? [28, 32, 44] : WHITE);
// A dark garment cannot get darker by a share of itself, so it falls toward black instead
const shadeOf = (g) =>
	lumaOf(g) < DARK_GARMENT ? mix(g, BLACK, 0.34) : mul(g, 0.8);

// The garment is the team's base color unless that blends into the skin or the card behind, and the trim is the first team color that stands out from it
const coachColors = (p) => {
	const { neutral, neutralIndex } = p.apparel;
	const [base, trim, accent] = p.team;
	if (neutral) {
		const garment = NEUTRALS[neutralIndex];
		const mark = contrasting(garment, [base, trim, accent]);
		return { garment, trim: mark, mark };
	}
	const garment =
		[base, trim, accent].find((c) => farFrom(c, p.skin) && farFrom(c, CARD)) ??
		NEUTRALS[0];
	const others = [base, trim, accent].filter((c) => c !== garment);
	const mark = contrasting(garment, others);
	return { garment, trim: mark, mark };
};

// Marks scale with the shoulders so they stay on the chest, inside the armpit line at 0.72 of the half-width
const MARK_X_RATIO = 0.5;
const LOGO_RATIO = 0.25;
const MARK_DROP = 92;
const MARK_FONT = '800 26px Archivo, "Helvetica Neue", Arial, sans-serif';
const drawShield = (ctx, x, y, garment, mark) => {
	const outer = new Path2D();
	outer.moveTo(x - 15, y - 15);
	outer.lineTo(x + 15, y - 15);
	outer.lineTo(x + 15, y + 2);
	outer.quadraticCurveTo(x + 15, y + 13, x, y + 20);
	outer.quadraticCurveTo(x - 15, y + 13, x - 15, y + 2);
	outer.closePath();
	fill(ctx, outer, rgba(mark));
	const inner = new Path2D();
	inner.moveTo(x - 10, y - 10);
	inner.lineTo(x + 10, y - 10);
	inner.lineTo(x + 10, y + 1);
	inner.quadraticCurveTo(x + 10, y + 9, x, y + 14);
	inner.quadraticCurveTo(x - 10, y + 9, x - 10, y + 1);
	inner.closePath();
	fill(ctx, inner, rgba(garment));
	fill(ctx, ellipse(x, y - 1, 4.2, 4.2), rgba(mark));
};
const SWOOSH_DROP = 4;
const SWOOSH_SIZE = { width: 38, height: 16 };
// A maker's mark fitted by its ink into a box centered on x and y
const drawOutfitter = (ctx, mark, x, y, width, height, color) => {
	const [x0, y0, x1, y1] = mark.ink;
	const scale = Math.min(width / (x1 - x0), height / (y1 - y0));
	ctx.save();
	ctx.translate(x - ((x0 + x1) / 2) * scale, y - ((y0 + y1) / 2) * scale);
	ctx.scale(scale, scale);
	ctx.fillStyle = color;
	ctx.fill(mark.path);
	ctx.restore();
};
// The maker's swoosh on the wearer's right chest, in the same color as the other marks
const drawSwoosh = (ctx, x, y, color) =>
	drawOutfitter(
		ctx,
		outfitterMark("nike"),
		x,
		y,
		SWOOSH_SIZE.width,
		SWOOSH_SIZE.height,
		rgba(color),
	);
// An SVG without a size reports zero, so it is drawn square
const drawLogo = (ctx, image, x, y, box) => {
	const w = image.naturalWidth || image.width || 1;
	const h = image.naturalHeight || image.height || 1;
	const scale = box / Math.max(w, h);
	ctx.drawImage(
		image,
		x - (w * scale) / 2,
		y - (h * scale) / 2,
		w * scale,
		h * scale,
	);
};
// The team mark sits on the wearer's left chest, which is the right of the image
const drawMark = (ctx, p, col, y, w) => {
	const dx = w * MARK_X_RATIO;
	const x = CX + dx;
	const cy = y + MARK_DROP;
	drawSwoosh(ctx, CX - dx, cy - SWOOSH_DROP, col.mark);
	if (p.logo) {
		drawLogo(ctx, p.logo, x, cy, w * LOGO_RATIO);
		return;
	}
	if (!p.abbrev) {
		drawShield(ctx, x, cy, col.garment, col.mark);
		return;
	}
	const size = p.abbrev.length <= 2 ? 28 : p.abbrev.length === 3 ? 24 : 19;
	ctx.save();
	ctx.font = MARK_FONT.replace("26px", `${size}px`);
	ctx.textAlign = "center";
	ctx.textBaseline = "middle";
	ctx.fillStyle = rgba(col.mark);
	ctx.fillText(p.abbrev, x, cy);
	ctx.restore();
};

// A U that opens upward, from the top-left through the bottom to the top-right
const uCurve = (path, a, top, bottom, moveFirst) => {
	const h = bottom - top;
	if (moveFirst) {
		path.moveTo(CX - a, top);
	} else {
		path.lineTo(CX - a, top);
	}
	path.bezierCurveTo(CX - a, top + h * 0.78, CX - a * 0.4, bottom, CX, bottom);
	path.bezierCurveTo(CX + a * 0.4, bottom, CX + a, top + h * 0.78, CX + a, top);
};
// The shoulder rounds into the deltoid inside the frame and the arm hangs from it, narrowing a little toward the cut
const armOut = (path, s, y, w) => {
	path.bezierCurveTo(
		CX + s * w * 0.97,
		y + 22,
		CX + s * w * 1.01,
		y + 44,
		CX + s * w,
		y + 78,
	);
	path.bezierCurveTo(
		CX + s * w * 0.995,
		y + 170,
		CX + s * w * 0.975,
		y + 300,
		CX + s * w * 0.965,
		620,
	);
};
const armIn = (path, s, n, y, w) => {
	path.lineTo(CX + s * w * 0.965, 620);
	path.bezierCurveTo(
		CX + s * w * 0.975,
		y + 300,
		CX + s * w * 0.995,
		y + 170,
		CX + s * w,
		y + 78,
	);
	path.bezierCurveTo(
		CX + s * w * 1.01,
		y + 44,
		CX + s * w * 0.97,
		y + 22,
		CX + s * w * 0.86,
		y + 14,
	);
	path.bezierCurveTo(
		CX + s * w * 0.72,
		y - 8,
		CX + s * (n + 34),
		y - 17,
		CX + s * n,
		y,
	);
};
const garmentShell = (head, n, y, w) => {
	const body = new Path2D();
	head(body);
	shoulderTop(body, 1, n, y, w, 14, 14);
	armOut(body, 1, y, w);
	armIn(body, -1, n, y, w);
	return body;
};
const ARMPIT = 0.74;
const ARMPIT_DROP = 66;
// Where the arm parts from the torso, from the armpit down to the bottom of the frame
const armpitPath = (s, y, w) => {
	const a = new Path2D();
	a.moveTo(CX + s * w * ARMPIT, y + ARMPIT_DROP);
	a.bezierCurveTo(
		CX + s * w * 0.7,
		y + 120,
		CX + s * w * 0.72,
		y + 220,
		CX + s * w * 0.75,
		620,
	);
	return a;
};
// The arm is the band outside the armpit line, shaded more on the right since the light comes from the left
const armShade = (ctx, s, y, w, g) => {
	const band = armpitPath(s, y, w);
	band.lineTo(CX + s * (w + 40), 620);
	band.lineTo(CX + s * (w + 40), y + ARMPIT_DROP - 40);
	band.closePath();
	const grad = ctx.createLinearGradient(CX + s * w * ARMPIT, 0, CX + s * w, 0);
	const dark = s > 0 ? shadeOf(g) : mul(g, 0.86);
	grad.addColorStop(0, rgba(mul(g, s > 0 ? 0.84 : 0.93)));
	grad.addColorStop(0.55, rgba(mul(g, s > 0 ? 0.9 : 0.98)));
	grad.addColorStop(1, rgba(dark));
	ctx.fillStyle = grad;
	ctx.fill(band);
};
// A soft fall-off toward the cut so the bust does not end on a hard color block
const torsoDepth = (ctx, y) => {
	const grad = ctx.createLinearGradient(0, y + 90, 0, 600);
	grad.addColorStop(0, "rgba(0,0,0,0)");
	grad.addColorStop(1, "rgba(0,0,0,0.13)");
	ctx.fillStyle = grad;
	ctx.fillRect(0, y + 90, 400, 600 - y);
};
const shoulderLight = (ctx, n, y, w) => {
	const grad = ctx.createRadialGradient(
		CX - w * 0.62,
		y + 10,
		4,
		CX - w * 0.62,
		y + 10,
		70,
	);
	grad.addColorStop(0, "rgba(255,255,255,0.12)");
	grad.addColorStop(1, "rgba(255,255,255,0)");
	ctx.fillStyle = grad;
	ctx.fillRect(CX - w - 10, y - 40, w, 140);
};
const paintShell = (ctx, p, col, body, n, y, w) => {
	const g = col.garment;
	fill(ctx, body, rgba(g));
	ctx.save();
	ctx.clip(body);
	for (const s of [-1, 1]) {
		armShade(ctx, s, y, w, g);
	}
	torsoDepth(ctx, y);
	shoulderLight(ctx, n, y, w);
	for (const s of [-1, 1]) {
		const seam = new Path2D();
		seam.moveTo(CX + s * (n + 14), y + 8);
		seam.quadraticCurveTo(
			CX + s * w * 0.58,
			y + 26,
			CX + s * w * ARMPIT,
			y + ARMPIT_DROP,
		);
		line(ctx, seam, rgba(mul(g, 0.6), 0.45), 1.3);
		line(ctx, armpitPath(s, y, w), rgba(mul(g, 0.42), 0.7), 2);
	}
	ctx.restore();
};
const inkShell = (ctx, p, col, body) => {
	if (p.ink) {
		line(ctx, body, rgba(mul(col.garment, 0.4)), INK_W);
	}
};
// The right half of every collar part turns from the light like the body does
const sidedFill = (ctx, path, color, s) =>
	fill(ctx, path, rgba(s > 0 ? mul(color, 0.9) : color));

// The hood bunches up behind the neck, so it shows as a wall on both sides of it
const hoodBackPath = (n, y) => {
	const hood = new Path2D();
	hood.moveTo(CX - n - 62, y + 34);
	hood.bezierCurveTo(CX - n - 70, y - 24, CX - n - 30, y - 62, CX, y - 62);
	hood.bezierCurveTo(
		CX + n + 30,
		y - 62,
		CX + n + 70,
		y - 24,
		CX + n + 62,
		y + 34,
	);
	hood.closePath();
	return hood;
};
const drawHoodBack = (ctx, p, col, frame) => {
	const n = frame.neck + 6;
	const y = frame.collar;
	const hood = hoodBackPath(n, y);
	fill(ctx, hood, rgba(mul(col.garment, 0.82)));
	ctx.save();
	ctx.clip(hood);
	fill(
		ctx,
		poly([
			[CX + 20, y - 60],
			[CX + 160, y - 60],
			[CX + 160, y + 40],
			[CX + 20, y + 40],
		]),
		rgba(shadeOf(col.garment), 0.6),
	);
	ctx.restore();
	const lining = new Path2D();
	lining.moveTo(CX - n - 30, y + 26);
	lining.bezierCurveTo(CX - n - 36, y - 18, CX - n - 12, y - 44, CX, y - 44);
	lining.bezierCurveTo(
		CX + n + 12,
		y - 44,
		CX + n + 36,
		y - 18,
		CX + n + 30,
		y + 26,
	);
	lining.closePath();
	fill(ctx, lining, rgba(mul(col.garment, 0.46)));
};

const drawHoodie = (ctx, p, col, frame) => {
	const n = frame.neck;
	const y = frame.collar;
	const w = shoulderHalf(p);
	const g = col.garment;
	const body = garmentShell(
		(b) => uCurve(b, n + 10, y - 8, y + 30, true),
		n + 10,
		y - 8,
		w,
	);
	paintShell(ctx, p, col, body, n, y, w);
	const roll = new Path2D();
	uCurve(roll, n + 46, y - 22, y + 58, true);
	uCurve(roll, n + 10, y - 8, y + 30, false);
	roll.closePath();
	ctx.save();
	ctx.clip(roll);
	fill(ctx, roll, rgba(mix(g, WHITE, 0.08)));
	fill(
		ctx,
		poly([
			[CX + 18, y - 40],
			[CX + 200, y - 40],
			[CX + 200, y + 80],
			[CX + 6, y + 80],
		]),
		rgba(shadeOf(g), 0.7),
	);
	ctx.restore();
	const rim = new Path2D();
	uCurve(rim, n + 10, y - 8, y + 30, true);
	line(ctx, rim, rgba(mul(g, 0.42)), 1.8);
	const edge = new Path2D();
	uCurve(edge, n + 46, y - 22, y + 58, true);
	line(ctx, edge, rgba(mul(g, 0.55), 0.8), 1.4);
	const cordColor = distanceOf(col.trim, g) >= CONTRAST ? col.trim : WHITE;
	for (const s of [-1, 1]) {
		const cord = new Path2D();
		cord.moveTo(CX + s * 13, y + 34);
		cord.quadraticCurveTo(CX + s * 21, y + 74, CX + s * 16, y + 112);
		line(ctx, cord, rgba(cordColor), 3.4);
		const tip = new Path2D();
		tip.moveTo(CX + s * 16, y + 110);
		tip.lineTo(CX + s * 16, y + 121);
		line(ctx, tip, rgba(mul(cordColor, 0.62)), 5);
	}
	drawMark(ctx, p, col, y, w);
	inkShell(ctx, p, col, body);
};

const drawQuarterZip = (ctx, p, col, frame) => {
	const n = frame.neck;
	const y = frame.collar;
	const w = shoulderHalf(p);
	const g = col.garment;
	const body = garmentShell(
		(b) => {
			b.moveTo(CX - n - 8, y - 6);
			b.lineTo(CX - 4.5, y - 6);
			b.lineTo(CX, y + 16);
			b.lineTo(CX + 4.5, y - 6);
			b.lineTo(CX + n + 8, y - 6);
		},
		n + 8,
		y - 6,
		w,
	);
	paintShell(ctx, p, col, body, n, y, w);
	const zipTop = y + 16;
	const tape = poly([
		[CX - 5, zipTop],
		[CX + 5, zipTop],
		[CX + 5, y + 84],
		[CX - 5, y + 84],
	]);
	fill(ctx, tape, rgba(mul(g, 0.7)));
	const teeth = new Path2D();
	teeth.moveTo(CX, zipTop + 2);
	teeth.lineTo(CX, y + 84);
	ctx.save();
	ctx.setLineDash([2.2, 2]);
	ctx.lineCap = "butt";
	ctx.strokeStyle = "rgba(214,218,226,0.95)";
	ctx.lineWidth = 3;
	ctx.stroke(teeth);
	ctx.restore();
	for (const s of [-1, 1]) {
		const flap = poly([
			[CX + s * (n + 16), y - 34],
			[CX + s * 10, y - 34],
			[CX + s * 0.5, y + 16],
			[CX + s * (n + 30), y + 12],
		]);
		sidedFill(ctx, flap, mix(g, WHITE, 0.05), s);
		ctx.save();
		ctx.clip(flap);
		const top = poly([
			[CX + s * (n + 20), y - 36],
			[CX + s * 6, y - 36],
			[CX + s * 6, y - 29],
			[CX + s * (n + 20), y - 29],
		]);
		fill(ctx, top, rgba(s > 0 ? mul(col.trim, 0.9) : col.trim));
		ctx.restore();
		line(ctx, flap, rgba(mul(g, 0.45), 0.9), 1.2);
	}
	fill(
		ctx,
		poly([
			[CX - 4.5, y + 16],
			[CX + 4.5, y + 16],
			[CX + 3.4, y + 30],
			[CX - 3.4, y + 30],
		]),
		"rgba(206,210,218,1)",
	);
	drawMark(ctx, p, col, y, w);
	inkShell(ctx, p, col, body);
};

const drawPolo = (ctx, p, col, frame) => {
	const n = frame.neck;
	const y = frame.collar;
	const w = shoulderHalf(p);
	const g = col.garment;
	const body = garmentShell(
		(b) => {
			b.moveTo(CX - n - 6, y - 8);
			b.lineTo(CX, y + 32);
			b.lineTo(CX + n + 6, y - 8);
		},
		n + 6,
		y - 8,
		w,
	);
	paintShell(ctx, p, col, body, n, y, w);
	const placket = poly([
		[CX - 8, y + 28],
		[CX + 8, y + 28],
		[CX + 8, y + 96],
		[CX - 8, y + 96],
	]);
	fill(ctx, placket, rgba(mul(g, 0.93)));
	line(ctx, placket, rgba(mul(g, 0.5), 0.8), 1.2);
	for (let i = 0; i < p.apparel.buttons; i++) {
		const by = y + 44 + i * 17;
		fill(ctx, ellipse(CX, by, 3.2, 3.2), rgba(mix(g, WHITE, 0.4)));
		line(ctx, ellipse(CX, by, 3.2, 3.2), rgba(mul(g, 0.5), 0.8), 1);
	}
	for (const s of [-1, 1]) {
		const leaf = poly([
			[CX + s * (n + 14), y - 24],
			[CX + s * (n + 5), y - 8],
			[CX + s * 3, y + 30],
			[CX + s * 15, y + 42],
			[CX + s * (n + 22), y + 6],
		]);
		sidedFill(ctx, leaf, mix(g, WHITE, 0.07), s);
		ctx.save();
		ctx.clip(leaf);
		const band = new Path2D();
		band.moveTo(CX + s * (n + 22), y + 6);
		band.lineTo(CX + s * 15, y + 42);
		band.lineTo(CX + s * 3, y + 30);
		ctx.lineJoin = "miter";
		ctx.lineCap = "butt";
		ctx.strokeStyle = rgba(s > 0 ? mul(col.trim, 0.9) : col.trim);
		ctx.lineWidth = 8;
		ctx.stroke(band);
		ctx.restore();
		line(ctx, leaf, rgba(mul(g, 0.45), 0.9), 1.2);
	}
	drawMark(ctx, p, col, y, w);
	inkShell(ctx, p, col, body);
};

const drawTee = (ctx, p, col, frame) => {
	const n = frame.neck;
	const y = frame.collar;
	const w = shoulderHalf(p);
	const neckline = (b, first) => {
		const left = [CX - n - 8, y - 8];
		const right = [CX + n + 8, y - 8];
		if (first) {
			b.moveTo(...left);
		} else {
			b.lineTo(...left);
		}
		b.quadraticCurveTo(CX, y + 52, ...right);
	};
	const body = garmentShell((b) => neckline(b, true), n + 8, y - 8, w);
	paintShell(ctx, p, col, body, n, y, w);
	const rib = new Path2D();
	neckline(rib, true);
	ctx.lineCap = "butt";
	ctx.strokeStyle = rgba(col.trim);
	ctx.lineWidth = 9;
	ctx.stroke(rib);
	line(ctx, rib, rgba(mul(col.garment, 0.45), 0.6), 1.2);
	drawMark(ctx, p, col, y, w);
	inkShell(ctx, p, col, body);
};

const APPAREL = {
	hoodie: drawHoodie,
	zip: drawQuarterZip,
	polo: drawPolo,
	tee: drawTee,
};
const drawCoachWear = (ctx, p, frame) =>
	APPAREL[p.apparel.kind](ctx, p, coachColors(p), frame);

// The cap sits on the head above the brows, with its bill tipped toward the viewer
const capColor = (p, col) =>
	[p.team[0], p.team[1]].find((c) => farFrom(c, p.skin) && farFrom(c, CARD)) ??
	col.garment;
const drawCap = (ctx, p, head) => {
	if (p.role !== "coach" || !p.apparel.cap) {
		return;
	}
	const col = coachColors(p);
	const cap = capColor(p, col);
	const seam = p.browY - 30;
	const half = p.temple + 7;
	const crown = new Path2D();
	crown.moveTo(CX - half, seam);
	crown.bezierCurveTo(
		CX - half - 4,
		seam - 70,
		CX - p.hw * 0.55,
		p.yT - 22,
		CX,
		p.yT - 22,
	);
	crown.bezierCurveTo(
		CX + p.hw * 0.55,
		p.yT - 22,
		CX + half + 4,
		seam - 70,
		CX + half,
		seam,
	);
	crown.closePath();
	const bill = new Path2D();
	bill.moveTo(CX - half - 6, seam - 2);
	bill.quadraticCurveTo(CX, seam + 44, CX + half + 6, seam - 2);
	bill.quadraticCurveTo(CX, seam + 8, CX - half - 6, seam - 2);
	const shadow = new Path2D();
	shadow.moveTo(CX - half, seam + 4);
	shadow.quadraticCurveTo(CX, seam + 54, CX + half, seam + 4);
	ctx.save();
	ctx.clip(head);
	ctx.translate(0, 7);
	fill(ctx, shadow, rgba(mul(p.skin, [0.7, 0.6, 0.56]), 0.5));
	ctx.restore();
	fill(ctx, crown, rgba(cap));
	ctx.save();
	ctx.clip(crown);
	fill(ctx, shadePlane(p), rgba(shadeOf(cap), 0.85));
	const seams = new Path2D();
	seams.moveTo(CX, p.yT - 22);
	seams.lineTo(CX, seam);
	line(ctx, seams, rgba(mul(cap, 0.6), 0.6), 1.4);
	const trim = distanceOf(col.mark, cap) >= CONTRAST ? col.mark : WHITE;
	fill(ctx, ellipse(CX, seam - 40, 11, 11), rgba(trim));
	fill(ctx, ellipse(CX, seam - 40, 5.5, 5.5), rgba(cap));
	ctx.restore();
	fill(ctx, bill, rgba(mul(cap, 0.86)));
	line(ctx, bill, rgba(mul(cap, 0.5), 0.7), 1.2);
};

// ---------- portrait ----------
export const drawPortrait = (canvas, p, kit, logo) => {
	const ctx = canvas.getContext("2d");
	ctx.setTransform(canvas.width / 400, 0, 0, canvas.width / 400, 0, 0);
	ctx.clearRect(0, 0, 400, 600);

	const gm = OFFICE_ROLES.includes(p.role);
	const k = gm ? 1.1 : 0.97;
	const topY = gm ? 88 : 64;
	const map = (y) => topY + (y - 118) * k;
	const frame = {
		y: map,
		neck: Math.min(p.neckW, p.jaw * 0.95) * k,
		chin: map(p.yC),
		collar: map(p.yC) + (gm ? 26 : 32),
	};
	const c = palette(p);
	const half = headHalf(p);
	const head = spline(mirror(half));
	const inHead = (draw) => {
		ctx.save();
		ctx.translate(CX, topY);
		ctx.scale(k, k);
		ctx.translate(-CX, -118);
		ctx.translate(CX, 330);
		ctx.rotate(p.tiltHead);
		ctx.translate(-CX, -330);
		draw();
		ctx.restore();
	};

	const kitted = !gm && kit !== undefined;
	if (kitted) {
		ctx.translate(CX, 0);
		ctx.scale(KIT.zoom, KIT.zoom);
		ctx.translate(-CX, -KIT.rise);
	}
	inHead(() => drawBackHair(ctx, p, c));
	if (p.role === "coach" && p.apparel.kind === "hoodie") {
		drawHoodBack(ctx, p, coachColors(p), frame);
	}
	if (!gm && !kitted) {
		fill(
			ctx,
			ellipse(CX, frame.collar + 2, frame.neck + 8, 13),
			rgba(mul(p.team[0], 0.45)),
		);
	}
	drawNeck(
		ctx,
		p,
		c,
		frame,
		head,
		inHead,
		kitted ? kitNeckPath(kit.geometry) : neckPath,
	);
	if (p.role === "coach") {
		drawCoachWear(ctx, logo ? { ...p, logo } : p, frame);
	} else if (gm) {
		drawSuit(ctx, p, frame);
	} else if (kitted) {
		drawKit(ctx, p, c, frame, kit);
	} else {
		drawJersey(ctx, p, frame);
	}
	inHead(() => {
		drawEar(ctx, p, c, -1);
		drawEar(ctx, p, c, 1);
		fill(ctx, head, rgba(c.base));
		ctx.save();
		ctx.clip(head);
		drawLight(ctx, p, c, head);
		drawCheeks(ctx, p, c);
		drawNose(ctx, p, c);
		drawAgeLines(ctx, p, c);
		ctx.restore();
		if (p.ink) {
			line(ctx, head, rgba(c.line), INK_W);
		}
		drawBeard(ctx, p, c, half, head);
		ctx.save();
		ctx.clip(head);
		drawMouth(ctx, p, c);
		for (const s of [-1, 1]) {
			drawEye(ctx, p, c, s);
			drawBrow(ctx, p, s);
		}
		drawMarks(ctx, p, c);
		drawGlasses(ctx, p);
		ctx.restore();
		drawHair(ctx, p, c, half, head);
		drawHeadband(ctx, p, head);
		drawCap(ctx, p, head);
	});
};
