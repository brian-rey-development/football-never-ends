import { outfitterMark } from "./outfitters.ts";
import { farFrom } from "./body.ts";
import { CX, ellipse, fill } from "./canvas.ts";
import { BLACK, WHITE, mix, mul, rgba } from "./color.ts";
import { NEUTRALS } from "./staff.ts";
import type { Coach, Ctx, Rgb } from "./types.ts";
import type { OutfitterMark } from "./outfitters.ts";

export type CoachColors = { garment: Rgb; trim: Rgb; mark: Rgb };

export const CARD: Rgb = [238, 238, 242];

export const CONTRAST = 120;

const DARK_GARMENT = 80;

const lumaOf = (c: Rgb) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];

export const distanceOf = (a: Rgb, b: Rgb) =>
	Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);

const contrasting = (garment: Rgb, options: Rgb[]): Rgb =>
	options.find((c) => distanceOf(c, garment) >= CONTRAST) ??
	(lumaOf(garment) > 140 ? [28, 32, 44] : WHITE);

// A dark garment cannot get darker by a share of itself, so it falls toward black instead
export const shadeOf = (g: Rgb) =>
	lumaOf(g) < DARK_GARMENT ? mix(g, BLACK, 0.34) : mul(g, 0.8);

// The garment is the team's base color unless that blends into the skin or the card behind, and the trim is the first team color that stands out from it
export const coachColors = (p: Coach): CoachColors => {
	const { neutral, neutralIndex } = p.apparel;
	const [base, trim, accent] = p.team;
	if (neutral) {
		const garment = NEUTRALS[neutralIndex] ?? NEUTRALS[0];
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

const shieldPath = (
	x: number,
	y: number,
	half: number,
	[top, shoulder, curve, tip]: [number, number, number, number],
) => {
	const path = new Path2D();
	path.moveTo(x - half, y + top);
	path.lineTo(x + half, y + top);
	path.lineTo(x + half, y + shoulder);
	path.quadraticCurveTo(x + half, y + curve, x, y + tip);
	path.quadraticCurveTo(x - half, y + curve, x - half, y + shoulder);
	path.closePath();
	return path;
};

const drawShield = (
	ctx: Ctx,
	x: number,
	y: number,
	garment: Rgb,
	mark: Rgb,
) => {
	fill(ctx, shieldPath(x, y, 15, [-15, 2, 13, 20]), rgba(mark));
	fill(ctx, shieldPath(x, y, 10, [-10, 1, 9, 14]), rgba(garment));
	fill(ctx, ellipse(x, y - 1, 4.2, 4.2), rgba(mark));
};

const SWOOSH_DROP = 4;

const SWOOSH_SIZE = { width: 38, height: 16 };

// A maker's mark fitted by its ink into a box centered on x and y
export const drawOutfitter = (
	ctx: Ctx,
	mark: OutfitterMark,
	x: number,
	y: number,
	width: number,
	height: number,
	color: string,
) => {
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
const drawSwoosh = (ctx: Ctx, x: number, y: number, color: Rgb) =>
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
export const drawLogo = (
	ctx: Ctx,
	image: HTMLImageElement | HTMLCanvasElement,
	x: number,
	y: number,
	box: number,
) => {
	const natural = image instanceof HTMLImageElement ? image : undefined;
	const w = natural?.naturalWidth || image.width || 1;
	const h = natural?.naturalHeight || image.height || 1;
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
export const drawMark = (
	ctx: Ctx,
	p: Coach,
	col: CoachColors,
	y: number,
	w: number,
) => {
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
