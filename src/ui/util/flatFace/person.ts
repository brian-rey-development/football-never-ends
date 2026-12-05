import { clamp } from "@fne/kernel";
import { hexToRgb, mapRgb, mix, mul } from "./color.ts";
import { feminize } from "./female.ts";
import { YOUNG_STYLES } from "./hairStyles.ts";
import { moodOf } from "./mood.ts";
import {
	AGE_RANGE,
	BUILDS,
	BUILD_OF,
	EYE_COLORS,
	FRAMES,
	GM_MIX,
	GREY,
	GROUPS,
	GROUP_MIX,
	HAIR_COLORS,
	HEADBAND_WHITE,
	OFFICE_ROLES,
	SHAPES,
	SHAPE_MIX,
	SHIRTS,
	STAFF_SPREAD,
	SUITS,
	TEAMS,
	skinColor,
} from "./population.ts";
import { choice, gauss, lerp, mulberry32, pick } from "./random.ts";
import { dress } from "./staff.ts";
import type { BuildName, Person, PersonInput, Rgb } from "./types.ts";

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
}: PersonInput): Person => {
	const rng = mulberry32(seed * 7919 + 13);
	const u = (lo: number, hi: number) => lerp(lo, hi, rng());
	const g = (sigma: number) => clamp(gauss(rng), -2.2, 2.2) * sigma;
	const gm = OFFICE_ROLES.includes(role);
	// Staff faces spread wider than players', whose helmets and numbers already tell them apart
	const gv = (sigma: number) => g(sigma * (gm ? STAFF_SPREAD : 1));
	const groupName = pick(rng, GROUP_MIX);
	const gmGroup = pick(rng, GM_MIX);
	const groupKey = groupOverride ?? (gm ? gmGroup : groupName);
	const group = GROUPS[groupKey];
	const playerAge = 21 + Math.floor(rng() ** 1.5 * 16);
	const [ageFrom, ageSpan] = role === "player" ? AGE_RANGE.gm : AGE_RANGE[role];
	const officeAge = ageFrom + Math.floor(((rng() + rng()) / 2) * ageSpan);
	const age = ageOverride ?? (gm ? officeAge : playerAge);
	const playerBuild = pick<BuildName>(rng, [
		["skill", 5],
		["big", 3],
		["line", 3],
	]);
	const build = BUILDS[role === "player" ? playerBuild : BUILD_OF[role]];
	const fat = clamp(u(...build.fat) + (gm ? (age - 45) / 120 : 0), 0, 1);
	const shape = SHAPES[pick(rng, SHAPE_MIX)];
	const tall = shape.long ?? 0;
	const hw = 86.5 + u(...build.wide) + g(2.4) + (shape.wide ?? 0);
	const toneRoll = rng();
	const tone = lerp(group.tone[0], group.tone[1], toneOverride ?? toneRoll);
	const skin = mapRgb(skinColor(tone), (c, i) => c * (1 + g(0.02) * (1 - i)));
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
	const seededTeam = choice(rng, TEAMS);
	const [colorA, colorB, colorC] = teamOverride ?? seededTeam;
	const team: [Rgb, Rgb, Rgb] = [
		hexToRgb(colorA),
		hexToRgb(colorB),
		hexToRgb(colorC),
	];
	const person: Person = {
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
		suit: choice(rng, SUITS),
		shirt: choice(rng, SHIRTS),
		tieStripe: rng() < 0.5,
		strandSeed: Math.floor(rng() * 1e9),
		tiltHead: g(0.017),
		browSkew: g(1.1),
		glasses:
			gm && rng() < 0.2 + (age - 40) / 90
				? {
						frame: choice(rng, FRAMES),
						round: rng() < 0.4,
						thick: 1.5 + rng() * 1.3,
					}
				: null,
		headband:
			!gm && rng() < 0.08 ? (rng() < 0.5 ? HEADBAND_WHITE : team[0]) : null,
		freckles:
			tone < 0.22 && rng() < (["red", "blond"].includes(hairName) ? 0.5 : 0.1),
		mole: rng() < 0.12 ? [g(30), 306 + g(26)] : null,
		underStubble: rng() < 0.45,
		...moodOf(seed, role),
	};
	return dress(sex === "female" ? feminize(person) : person, teamAbbrev);
};
