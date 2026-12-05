import {
	CX,
	R,
	SIDES,
	ellipse,
	fill,
	layer,
	mirror,
	poly,
	spline,
	stamp,
} from "./canvas.ts";
import { BLACK, mix, rgba } from "./color.ts";
import { type HairGeo, hairDetail, hairGeometry, scallop } from "./hair.ts";
import { STYLES } from "./hairStyles.ts";
import { mulberry32 } from "./random.ts";
import type { Ctx, Palette, Person, Poly, Side } from "./types.ts";

const drawBun = (ctx: Ctx, p: Person, c: Palette) => {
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

const drawTail = (ctx: Ctx, p: Person, c: Palette) => {
	const s: Side = p.strandSeed % 2 ? 1 : -1;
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

export const drawBackHair = (ctx: Ctx, p: Person, c: Palette) => {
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
		for (const s of SIDES) {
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

const drawFade = (h: Ctx, c: Palette, p: Person, fade: number) => {
	for (const s of SIDES) {
		fill(
			h,
			poly([
				[CX + s * p.hw * 0.6, p.yT + 76],
				[CX + s * (p.hw + 60), p.yT + 46],
				[CX + s * (p.hw + 60), 300],
				[CX + s * p.hw * 0.6, 300],
			]),
			rgba(s > 0 ? c.shadow : c.base, 0.62 * fade),
		);
	}
};

const drawHairShadow = (ctx: Ctx, c: Palette, geo: HairGeo, head: Path2D) => {
	ctx.save();
	ctx.clip(head);
	ctx.translate(0, 6);
	for (const region of geo.regions) {
		fill(ctx, region, rgba(c.shadow));
	}
	ctx.restore();
};

export const drawHair = (
	ctx: Ctx,
	p: Person,
	c: Palette,
	half: Poly,
	head: Path2D,
) => {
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
		drawFade(h, c, p, style.fade);
	}
	h.globalCompositeOperation = "source-over";
	if (style.top >= 8) {
		drawHairShadow(ctx, c, geo, head);
	}
	ctx.save();
	ctx.globalAlpha = style.dense;
	stamp(ctx, h);
	ctx.restore();
};
