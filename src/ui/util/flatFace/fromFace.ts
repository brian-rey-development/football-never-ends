import { clamp01 } from "@fne/kernel";
import type { FaceConfig } from "facesjs";
import { DEFAULT_TEAM_COLORS } from "../../../common/constants.ts";
import { hexToRgb, type PersonInput, type PopulationGroup } from "./engine.js";

type Skin = { group: PopulationGroup; tone: number };

// The skin colors facesjs assigns to each race, lightest first
const SKIN_PALETTES: Record<PopulationGroup, readonly string[]> = {
	white: ["#f2d6cb", "#ddb7a0"],
	asian: ["#fedac7", "#f0c5a3", "#eab687"],
	brown: ["#bb876f", "#aa816f", "#a67358"],
	black: ["#ad6453", "#74453d", "#5c3937"],
};

// A custom skin color has no race, so its brightness picks the group and the tone inside it
const LUMA_BANDS: readonly {
	group: PopulationGroup;
	from: number;
	to: number;
}[] = [
	{ group: "white", from: 225, to: 185 },
	{ group: "brown", from: 185, to: 125 },
	{ group: "black", from: 125, to: 55 },
];
const LUMA_WEIGHTS = [0.299, 0.587, 0.114] as const;

// Parts of a stored face that follow the team and not the person
const TEAM_FIELDS = new Set(["teamColors", "jersey", "accessories"]);

const HASH_BASE = 31;
const HASH_MASK = 0x7fffffff;

const hashText = (text: string, start = 0) =>
	[...text].reduce(
		(hash, char) => (hash * HASH_BASE + char.charCodeAt(0)) & HASH_MASK,
		start,
	);

const skinFromPalette = (color: string): Skin | undefined => {
	for (const [group, palette] of Object.entries(SKIN_PALETTES)) {
		const index = palette.indexOf(color);
		if (index >= 0) {
			return {
				group: group as PopulationGroup,
				tone: index / (palette.length - 1),
			};
		}
	}
	return undefined;
};

const skinFromLuma = (color: string): Skin => {
	const [r, g, b] = hexToRgb(color);
	const luma = r * LUMA_WEIGHTS[0] + g * LUMA_WEIGHTS[1] + b * LUMA_WEIGHTS[2];
	const band = LUMA_BANDS.find(({ to }) => luma >= to) ?? LUMA_BANDS.at(-1)!;
	return {
		group: band.group,
		tone: clamp01((band.from - luma) / (band.from - band.to)),
	};
};

export const skinOf = (color: unknown): Skin | undefined => {
	if (typeof color !== "string") {
		return undefined;
	}
	const hex = color.toLowerCase();
	return skinFromPalette(hex) ?? skinFromLuma(hex);
};

// facesjs gives every woman an eye from its female set, and no man one
const FEMALE_PART_PREFIX = "female";
export const sexOf = (face: FaceConfig) =>
	face.eye?.id?.startsWith(FEMALE_PART_PREFIX) ? "female" : "male";

const seedOf = (face: FaceConfig) =>
	hashText(
		JSON.stringify(
			Object.entries(face).filter(([field]) => !TEAM_FIELDS.has(field)),
		),
	);

// The jersey's block digits cover 0 through 9, and a chest holds two of them
const JERSEY_NUMBER = /^\d{1,2}$/;
const printableNumber = (number: string | undefined) =>
	number !== undefined && JERSEY_NUMBER.test(number) ? number : undefined;

// The portrait is derived from the stored facesjs face, so every player keeps one look without any new data in the league file
export const personFromFace = (
	face: FaceConfig,
	{
		age,
		colors = DEFAULT_TEAM_COLORS,
		number,
	}: { age?: number; colors?: [string, string, string]; number?: string },
): PersonInput => {
	const skin = skinOf(face.body?.color);
	const hair = face.hair?.color;
	return {
		seed: seedOf(face),
		role: "player",
		sex: sexOf(face),
		age,
		group: skin?.group,
		tone: skin?.tone,
		hair: typeof hair === "string" ? hexToRgb(hair) : undefined,
		team: colors,
		number: printableNumber(number),
	};
};

export type StaffMember = {
	eid: number;
	firstName: string;
	lastName: string;
	gender: "male" | "female";
	born?: { year: number };
};

const staffSeed = (member: StaffMember) =>
	hashText(`${member.firstName} ${member.lastName}`, member.eid);

const ageIn = (member: StaffMember, season: number | undefined) =>
	season !== undefined && member.born ? season - member.born.year : undefined;

export const personFromGm = (gm: StaffMember): PersonInput => ({
	seed: staffSeed(gm),
	role: "gm",
	sex: gm.gender,
});

// A head coach wears his team's colors, so the same coach looks different after a move and keeps his face
export const personFromCoach = (
	coach: StaffMember,
	colors: [string, string, string] = DEFAULT_TEAM_COLORS,
	abbrev?: string,
	season?: number,
): PersonInput => ({
	seed: staffSeed(coach),
	role: "coach",
	sex: coach.gender,
	age: ageIn(coach, season),
	team: colors,
	teamAbbrev: abbrev,
});

// An owner dresses in business clothes, so the team colors play no part
export const personFromOwner = (
	owner: StaffMember,
	season?: number,
): PersonInput => ({
	seed: staffSeed(owner),
	role: "owner",
	sex: owner.gender,
	age: ageIn(owner, season),
});
