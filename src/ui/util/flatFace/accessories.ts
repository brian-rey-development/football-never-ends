import { farFrom } from "./body.ts";
import { CX, SIDES, ellipse, fill, line, poly } from "./canvas.ts";
import {
	CARD,
	CONTRAST,
	type CoachColors,
	coachColors,
	distanceOf,
	shadeOf,
} from "./coachMarks.ts";
import { WHITE, mul, rgba } from "./color.ts";
import { isCoach } from "./staff.ts";
import { shadePlane } from "./skinLight.ts";
import type { Coach, Ctx, Person, Rgb } from "./types.ts";

export const drawGlasses = (ctx: Ctx, p: Person) => {
	if (!p.glasses) {
		return;
	}
	const yE = 258;
	const w = p.eyeW * 0.5 + 10;
	const hgt = p.glasses.round ? 15 : 12.5;
	const color = rgba(p.glasses.frame);
	for (const s of SIDES) {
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

export const drawHeadband = (ctx: Ctx, p: Person, head: Path2D) => {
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

// The cap sits on the head above the brows, with its bill tipped toward the viewer
const capColor = (p: Coach, col: CoachColors): Rgb =>
	[p.team[0], p.team[1]].find((c) => farFrom(c, p.skin) && farFrom(c, CARD)) ??
	col.garment;

const capPaths = (p: Person, seam: number, half: number) => {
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
	return { crown, bill, shadow };
};

export const drawCap = (ctx: Ctx, p: Person, head: Path2D) => {
	if (!isCoach(p) || !p.apparel.cap) {
		return;
	}
	const col = coachColors(p);
	const cap = capColor(p, col);
	const seam = p.browY - 30;
	const half = p.temple + 7;
	const { crown, bill, shadow } = capPaths(p, seam, half);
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
