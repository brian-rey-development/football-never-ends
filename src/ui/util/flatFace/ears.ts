import { CX, SIDES, ellipse, fill, lens, line, spline } from "./canvas.ts";
import { mul, rgba } from "./color.ts";
import type { Ctx, Palette, Person, Side } from "./types.ts";

export const drawEar = (ctx: Ctx, p: Person, c: Palette, s: Side) => {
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
};

export const drawNose = (ctx: Ctx, p: Person, c: Palette) => {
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
	for (const s of SIDES) {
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
