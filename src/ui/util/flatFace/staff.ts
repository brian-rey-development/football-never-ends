import { choice, mulberry32, pick } from "./random.ts";
import type {
	Coach,
	CoachApparel,
	HairStyle,
	Person,
	Rgb,
	Weighted,
} from "./types.ts";

// What a head coach wears is rolled from its own stream, so the face and body a seed gives stay the same whatever the role adds
const COACH_KINDS: Weighted<CoachApparel> = [
	["hoodie", 40],
	["zip", 25],
	["polo", 20],
	["tee", 15],
];

const NEUTRAL_SHARE = 0.2;

const CAP_SHARE = 0.15;

// A cap would sit on top of the volume of any other style
const CAP_STYLES: readonly HairStyle[] = [
	"bald",
	"horseshoe",
	"shaved",
	"buzz",
	"fade",
	"crew",
	"crop",
	"sidePart",
];

export const NEUTRALS: [Rgb, ...Rgb[]] = [
	[150, 154, 162],
	[236, 238, 242],
	[112, 116, 124],
];

const OWNER_TIES: [Rgb, Rgb][] = [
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

const abbrevOf = (text: string | undefined) => {
	const clean = String(text ?? "")
		.toUpperCase()
		.replace(/[^\dA-Z]/g, "")
		.slice(0, ABBREV_MAX);
	return clean === "" ? undefined : clean;
};

export const isCoach = (p: Person): p is Coach =>
	p.role === "coach" && p.apparel !== undefined;

export const dress = (p: Person, teamAbbrev: string | undefined): Person => {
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
		const [tie, tieAccent] = choice(rng, OWNER_TIES);
		return {
			...p,
			tie,
			tieAccent,
			openCollar: !p.female && rng() < OPEN_COLLAR_SHARE,
		};
	}
	return p;
};
