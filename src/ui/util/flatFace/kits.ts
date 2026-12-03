import { collegeLogoURL } from "../../../common/collegeIdentity.ts";
import { NFL_TEAMS } from "../../../common/nflTeams.ts";
import collegeLayout from "./collegeKitLayout.json";
import type { Kit, KitGeometry, KitMarks } from "./engine.js";
import nflLayout from "./nflKitLayout.json";
import { isOutfitter, outfitterMark, type Outfitter } from "./outfitters.ts";

// tools/jerseys/build.py writes one file per team, so a page loads only the jerseys it shows, with a layout that measures them
const spriteOf = (league: "nfl" | "college", stem: string) =>
	`/img/jerseys/${league}/${stem}.webp`;

// The side a team plays on, which tells an NFL team's home jersey from its away one
export type Side = "home" | "away";

type SpriteLayout = { cellWidth: number; cellHeight: number };
type CollegeEntry = {
	numberTop: number;
	numberHeight: number;
	numberFill: string;
	numberOutline: string;
	outfitter: string;
	conference: string;
};

// A college jersey's chest prints, drawn as vectors over the sprite so they stay sharp at any size
type MarksSpec = Omit<KitMarks, "outfitter" | "logo" | "conference"> & {
	outfitter: Outfitter;
	logo?: string;
	conference: string;
};

export type KitSpec = Omit<Kit, "image" | "marks"> & {
	sprite: string;
	marks?: MarksSpec;
};

type NumberColors = { fill: string; outline: string };

// Home jersey numbers, the fill and the trim around it
const NFL_NUMBER_COLORS: Record<string, NumberColors> = {
	BUF: { fill: "#FFFFFF", outline: "#C60C30" },
	MIA: { fill: "#FFFFFF", outline: "#005778" },
	NE: { fill: "#FFFFFF", outline: "#C60C30" },
	NYJ: { fill: "#FFFFFF", outline: "#003F2D" },
	BAL: { fill: "#FFFFFF", outline: "#000000" },
	CIN: { fill: "#FFFFFF", outline: "#FB4F14" },
	CLE: { fill: "#FF3C00", outline: "#FFFFFF" },
	PIT: { fill: "#FFB612", outline: "#000000" },
	HOU: { fill: "#FFFFFF", outline: "#A71930" },
	IND: { fill: "#FFFFFF", outline: "#002C5F" },
	JAX: { fill: "#FFFFFF", outline: "#000000" },
	TEN: { fill: "#FFFFFF", outline: "#0C2340" },
	DEN: { fill: "#0A2343", outline: "#FFFFFF" },
	KC: { fill: "#FFFFFF", outline: "#FFB612" },
	LV: { fill: "#FFFFFF", outline: "#A5ACAF" },
	LAC: { fill: "#FFFFFF", outline: "#FFC20E" },
	DAL: { fill: "#003594", outline: "#041E42" },
	NYG: { fill: "#FFFFFF", outline: "#A71930" },
	PHI: { fill: "#FFFFFF", outline: "#000000" },
	WSH: { fill: "#FFFFFF", outline: "#FFB612" },
	CHI: { fill: "#FFFFFF", outline: "#E64100" },
	DET: { fill: "#FFFFFF", outline: "#B0B7BC" },
	GB: { fill: "#FFFFFF", outline: "#203731" },
	MIN: { fill: "#FFFFFF", outline: "#FFC62F" },
	ATL: { fill: "#FFFFFF", outline: "#A71930" },
	CAR: { fill: "#0085CA", outline: "#FFFFFF" },
	NO: { fill: "#D3BC8D", outline: "#FFFFFF" },
	TB: { fill: "#FFFFFF", outline: "#34302B" },
	ARI: { fill: "#FFFFFF", outline: "#000000" },
	LAR: { fill: "#FFFFFF", outline: "#FFD100" },
	SF: { fill: "#FFFFFF", outline: "#000000" },
	SEA: { fill: "#FFFFFF", outline: "#69BE28" },
};

const wholeCell = (layout: SpriteLayout): Kit["cell"] => [
	0,
	0,
	layout.cellWidth,
	layout.cellHeight,
];

type NflEntry = { cloth: string; awayCloth: string };
const NFL_ENTRIES: Record<string, NflEntry> = nflLayout.kits;

// Two colors this far apart, summed over the channels, are different colors, and a number reads on cloth this far from it in brightness
const SAME_COLOR = 120;
const READABLE = 90;
const LUMA = [0.299, 0.587, 0.114];
const HEX_CHANNELS = [1, 3, 5];

const channels = (hex: string) =>
	HEX_CHANNELS.map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const close = (a: string, b: string) =>
	channels(a).reduce((sum, c, i) => sum + Math.abs(c - channels(b)[i]!), 0) <
	SAME_COLOR;
const brightness = (hex: string) =>
	channels(hex).reduce((sum, c, i) => sum + c * LUMA[i]!, 0);

// The away jersey swaps the cloth with the white of the prints, and the number swaps along with them
export const awayNumbers = (
	home: NumberColors,
	{ cloth, awayCloth }: NflEntry,
): NumberColors => {
	const swap = (color: string) =>
		close(color, awayCloth) ? cloth : close(color, cloth) ? awayCloth : color;
	const fill = swap(home.fill);
	const readable =
		Math.abs(brightness(fill) - brightness(awayCloth)) > READABLE;
	return { fill: readable ? fill : cloth, outline: swap(home.outline) };
};

const nflKit = (stem: string, numbers: NumberColors): KitSpec => ({
	sprite: spriteOf("nfl", stem),
	cell: wholeCell(nflLayout),
	resolution: nflLayout.resolution,
	geometry: nflLayout.geometry,
	numberFill: numbers.fill,
	numberOutline: numbers.outline,
});

const colorsKey = (colors: readonly string[]) =>
	colors.map((color) => color.toUpperCase()).join();

// A team is drawn in its real jersey only while it keeps that team's exact colors, so a recolored or custom team never wears a jersey that contradicts its colors
const NFL_KITS = new Map<string, Record<Side, KitSpec>>(
	NFL_TEAMS.map(({ abbrev, colors }) => {
		const numbers = NFL_NUMBER_COLORS[abbrev]!;
		const away = awayNumbers(numbers, NFL_ENTRIES[abbrev]!);
		return [
			colorsKey(colors),
			{
				home: nflKit(abbrev, numbers),
				away: nflKit(`${abbrev}-away`, away),
			},
		];
	}),
);

const COLLEGE_ENTRIES: Record<string, CollegeEntry> = collegeLayout.kits;

const collegeMarks = (
	abbrev: string,
	outfitter: string,
	conference: string,
): MarksSpec => {
	if (!isOutfitter(outfitter)) {
		throw new Error(`Unknown outfitter ${outfitter} for ${abbrev}`);
	}
	return {
		outfitter,
		logo: collegeLogoURL(abbrev),
		conference: `/img/conferences/${conference}.png`,
		brandAt: collegeLayout.marks.brand,
		logoAt: collegeLayout.marks.logo,
		conferenceAt: collegeLayout.marks.conference,
	};
};

const collegeKit = (
	abbrev: string,
	{ numberTop, numberHeight, outfitter, conference, ...colors }: CollegeEntry,
): KitSpec => {
	const geometry: KitGeometry = {
		...collegeLayout.geometry,
		numberTop,
		numberHeight,
	};
	return {
		sprite: spriteOf("college", abbrev),
		cell: wholeCell(collegeLayout),
		resolution: collegeLayout.resolution,
		geometry,
		marks: collegeMarks(abbrev, outfitter, conference),
		...colors,
	};
};

// By program abbreviation, for the programs whose jerseys the sheets in tools/jerseys/college cover
const COLLEGE_KITS = new Map<string, KitSpec>(
	Object.entries(COLLEGE_ENTRIES).map(([abbrev, entry]) => [
		abbrev,
		collegeKit(abbrev, entry),
	]),
);

export const kitFor = (
	colors: readonly string[] | undefined,
	side: Side = "home",
) => (colors ? NFL_KITS.get(colorsKey(colors))?.[side] : undefined);

export const collegeKitFor = (abbrev: string | undefined) =>
	abbrev === undefined ? undefined : COLLEGE_KITS.get(abbrev);

const images = new Map<string, Promise<HTMLImageElement>>();

const decodeSprite = async (url: string) => {
	const image = new Image();
	image.src = url;
	await image.decode();
	return image;
};

export const loadImage = (url: string) => {
	const cached = images.get(url);
	if (cached) {
		return cached;
	}
	const loading = decodeSprite(url).catch((error: unknown) => {
		// A failed load is retried by the next portrait instead of being cached
		images.delete(url);
		throw error;
	});
	images.set(url, loading);
	return loading;
};

// A logo that fails to load leaves its spot plain rather than losing the whole jersey
const optionalImage = (url: string | undefined) =>
	url ? loadImage(url).catch(() => undefined) : undefined;

const loadMarks = async ({
	outfitter,
	logo,
	conference,
	...spots
}: MarksSpec): Promise<KitMarks> => {
	const [logoImage, conferenceImage] = await Promise.all([
		optionalImage(logo),
		optionalImage(conference),
	]);
	return {
		...spots,
		outfitter: outfitterMark(outfitter),
		logo: logoImage,
		conference: conferenceImage,
	};
};

export const loadKit = async ({
	sprite,
	marks,
	...spec
}: KitSpec): Promise<Kit> => {
	const [image, loadedMarks] = await Promise.all([
		loadImage(sprite),
		marks ? loadMarks(marks) : undefined,
	]);
	return { ...spec, image, marks: loadedMarks };
};
