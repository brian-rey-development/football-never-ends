import type { Look } from "../teams/look.ts";
import type { RigInfo } from "../types.ts";
import type { KIT_CELLS } from "./asset.generated.ts";

export type Palette = Record<(typeof KIT_CELLS)[number], string>;

const SKIN = ["#e9bd96", "#b0764d", "#68402a"];
const LIPS = ["#b9766a", "#8a5242", "#54332a"];
const WHITE = "#f4f4f2";
const BLACK = "#17191d";

const isLight = (hex: string): boolean =>
	0.299 * Number.parseInt(hex.slice(1, 3), 16) +
		0.587 * Number.parseInt(hex.slice(3, 5), 16) +
		0.114 * Number.parseInt(hex.slice(5, 7), 16) >
	140;
const ink = (hex: string): string => (isLight(hex) ? BLACK : WHITE);
/** The mark takes the team colour only when it stands out from the cloth behind it. */
const mark = (behind: string, wanted: string): string =>
	isLight(behind) === isLight(wanted) ? ink(behind) : wanted;

/** Small differences between teammates, chosen from the name so a replay matches the live play. */
export const variantOf = (info: RigInfo): number =>
	(info.num * 7 + info.last.length * 3) % 10;

function skinCells(look: Look, tone: number, h: number) {
	const skin = SKIN[tone]!,
		sleeve = look.sleeve ?? BLACK;
	const glove = h % 2 === 0 ? look.glove : WHITE;
	return {
		skin,
		lips: LIPS[tone]!,
		eye: "#1c1411",
		bicep: h % 5 === 0 ? WHITE : skin,
		forearm: h % 4 === 1 ? sleeve : skin,
		wristTape: h % 3 === 0 ? skin : WHITE,
		glove,
		gloveTrim: look.trim,
		swooshGlove: look.ref ? glove : mark(glove, look.trim),
	};
}

function sleeveCells(look: Look) {
	const base = look.jersey,
		style = look.style?.sleeve ?? "solid";
	const band = style === "band",
		double = style === "double";
	return {
		sleeve: base,
		sleeveStripe: band || double ? look.trim : base,
		sleeveGap: band ? look.trim : double ? (look.numOut ?? WHITE) : base,
		sleeveCuff: look.trim,
		collar: look.trim,
		swoosh: look.ref ? base : mark(base, look.num ?? WHITE),
	};
}

function pantsCells(look: Look, info: RigInfo) {
	const style = look.style?.pants ?? "single",
		pants = look.pants;
	const centre =
		style === "none" || style === "double"
			? pants
			: style === "tri"
				? (look.pstripe2 ?? look.pstripe)
				: look.pstripe;
	const edge = style === "none" ? pants : look.pstripe;
	return {
		pants,
		pantsStripe: centre,
		pantsStripeEdge: edge,
		swooshPants: look.ref ? pants : mark(pants, look.pstripe),
		belt: BLACK,
		buckle: "#c8ccd4",
		towel: info.pos === "QB" || info.pos === "WR" ? WHITE : pants,
	};
}

/** Teammates wear different colourways of the same cleat. */
function cleatCells(look: Look, h: number) {
	const way = look.ref ? 1 : h % 3;
	const upper = way === 2 ? look.trim : look.shoe;
	const accent = way === 0 ? look.trim : way === 2 ? look.shoe : upper;
	return {
		shoe: upper,
		shoeTrim: accent,
		shoeSwoosh: way === 0 ? mark(upper, look.trim) : ink(upper),
		shoeCollar: way === 1 ? upper : ink(upper),
		sole: isLight(upper) ? "#cfd2d8" : "#23262b",
		cleat: way === 1 ? "#c8ccd4" : "#2a2d33",
	};
}

function legCells(look: Look) {
	return {
		sock: look.sock,
		sockBand: look.style?.sock === "stripe" ? look.sock2 : look.sock,
		sockLow: look.sock2,
	};
}

export function paletteOf(look: Look, info: RigInfo): Palette {
	const h = variantOf(info);
	return {
		...skinCells(look, info.tone ?? 0, h),
		...sleeveCells(look),
		...pantsCells(look, info),
		...legCells(look),
		...cleatCells(look, h),
		mask: look.mask,
		strap: WHITE,
		bumper: WHITE,
		dark: "#101216",
		pad: BLACK,
	};
}
