import { clamp } from "@fne/kernel";
import { mix, mul } from "./color.ts";
import { GREY, HEADBAND_WHITE, OFFICE_ROLES } from "./population.ts";
import { choice, lerp, mulberry32, pick } from "./random.ts";
import type {
	HairStyle,
	Person,
	PersonRole,
	PopulationGroup,
	Range,
	Rgb,
	Weighted,
} from "./types.ts";

const FEMALE_STYLES: Record<PopulationGroup, Weighted<HairStyle>> = {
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

const ATHLETE_STYLES: readonly HairStyle[] = ["ponytail", "bun", "braids"];

const ATHLETE_STYLE_BOOST = 2.5;

const FEMALE_NECK: Record<PersonRole, Range> = {
	player: [38, 45],
	gm: [35, 42],
	owner: [35, 42],
	coach: [36, 43],
};

const FEMALE_GREY = 0.45;

const BLOUSES: Rgb[] = [
	[244, 245, 248],
	[238, 231, 218],
	[214, 226, 240],
	[232, 208, 206],
	[36, 40, 52],
];

const EARRINGS: Rgb[] = [
	[214, 180, 92],
	[222, 224, 230],
];

// A woman keeps the skull, tone and eyes the seed gave her; the jaw, brows, lips, neck and hair change, drawn from a separate random stream so men stay as they were
export const feminize = (p: Person): Person => {
	const rng = mulberry32(p.seed * 4513 + 29);
	const gm = OFFICE_ROLES.includes(p.role);
	const hw = p.hw - 3;
	const narrow = hw / p.hw;
	const styles = FEMALE_STYLES[p.group].map(
		([name, weight]): [HairStyle, number] => [
			name,
			!gm && ATHLETE_STYLES.includes(name)
				? weight * ATHLETE_STYLE_BOOST
				: weight,
		],
	);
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
		earring: rng() < 0.6 ? choice(rng, EARRINGS) : null,
		shirt: choice(rng, BLOUSES),
		headband:
			!gm && rng() < 0.14 ? (rng() < 0.5 ? HEADBAND_WHITE : p.team[0]) : null,
	};
};
