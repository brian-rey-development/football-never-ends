import { shoulderHalf } from "./body.ts";
import { CX, SIDES, ellipse, fill, line, poly } from "./canvas.ts";
import {
	CONTRAST,
	type CoachColors,
	coachColors,
	distanceOf,
	drawMark,
	shadeOf,
} from "./coachMarks.ts";
import type { Coach, CoachApparel, Ctx, Frame, Point, Rgb } from "./types.ts";
import { WHITE, mix, mul, rgba } from "./color.ts";
import { garmentShell, paintShell, sidedFill, uCurve } from "./garment.ts";

// The hood bunches up behind the neck, so it shows as a wall on both sides of it
const hoodBackPath = (n: number, y: number) => {
	const hood = new Path2D();
	hood.moveTo(CX - n - 62, y + 34);
	hood.bezierCurveTo(CX - n - 70, y - 24, CX - n - 30, y - 62, CX, y - 62);
	hood.bezierCurveTo(
		CX + n + 30,
		y - 62,
		CX + n + 70,
		y - 24,
		CX + n + 62,
		y + 34,
	);
	hood.closePath();
	return hood;
};

export const drawHoodBack = (ctx: Ctx, col: CoachColors, frame: Frame) => {
	const n = frame.neck + 6;
	const y = frame.collar;
	const hood = hoodBackPath(n, y);
	fill(ctx, hood, rgba(mul(col.garment, 0.82)));
	ctx.save();
	ctx.clip(hood);
	fill(
		ctx,
		poly([
			[CX + 20, y - 60],
			[CX + 160, y - 60],
			[CX + 160, y + 40],
			[CX + 20, y + 40],
		]),
		rgba(shadeOf(col.garment), 0.6),
	);
	ctx.restore();
	const lining = new Path2D();
	lining.moveTo(CX - n - 30, y + 26);
	lining.bezierCurveTo(CX - n - 36, y - 18, CX - n - 12, y - 44, CX, y - 44);
	lining.bezierCurveTo(
		CX + n + 12,
		y - 44,
		CX + n + 36,
		y - 18,
		CX + n + 30,
		y + 26,
	);
	lining.closePath();
	fill(ctx, lining, rgba(mul(col.garment, 0.46)));
};

const drawHoodie = (ctx: Ctx, p: Coach, col: CoachColors, frame: Frame) => {
	const n = frame.neck;
	const y = frame.collar;
	const w = shoulderHalf(p);
	const g = col.garment;
	const body = garmentShell(
		(b) => uCurve(b, n + 10, y - 8, y + 30, true),
		n + 10,
		y - 8,
		w,
	);
	paintShell(ctx, col, body, n, y, w);
	const roll = new Path2D();
	uCurve(roll, n + 46, y - 22, y + 58, true);
	uCurve(roll, n + 10, y - 8, y + 30, false);
	roll.closePath();
	ctx.save();
	ctx.clip(roll);
	fill(ctx, roll, rgba(mix(g, WHITE, 0.08)));
	fill(
		ctx,
		poly([
			[CX + 18, y - 40],
			[CX + 200, y - 40],
			[CX + 200, y + 80],
			[CX + 6, y + 80],
		]),
		rgba(shadeOf(g), 0.7),
	);
	ctx.restore();
	const rim = new Path2D();
	uCurve(rim, n + 10, y - 8, y + 30, true);
	line(ctx, rim, rgba(mul(g, 0.42)), 1.8);
	const edge = new Path2D();
	uCurve(edge, n + 46, y - 22, y + 58, true);
	line(ctx, edge, rgba(mul(g, 0.55), 0.8), 1.4);
	const cordColor = distanceOf(col.trim, g) >= CONTRAST ? col.trim : WHITE;
	for (const s of SIDES) {
		const cord = new Path2D();
		cord.moveTo(CX + s * 13, y + 34);
		cord.quadraticCurveTo(CX + s * 21, y + 74, CX + s * 16, y + 112);
		line(ctx, cord, rgba(cordColor), 3.4);
		const tip = new Path2D();
		tip.moveTo(CX + s * 16, y + 110);
		tip.lineTo(CX + s * 16, y + 121);
		line(ctx, tip, rgba(mul(cordColor, 0.62)), 5);
	}
	drawMark(ctx, p, col, y, w);
};

const drawZip = (ctx: Ctx, g: Rgb, y: number) => {
	const zipTop = y + 16;
	const tape = poly([
		[CX - 5, zipTop],
		[CX + 5, zipTop],
		[CX + 5, y + 84],
		[CX - 5, y + 84],
	]);
	fill(ctx, tape, rgba(mul(g, 0.7)));
	const teeth = new Path2D();
	teeth.moveTo(CX, zipTop + 2);
	teeth.lineTo(CX, y + 84);
	ctx.save();
	ctx.setLineDash([2.2, 2]);
	ctx.lineCap = "butt";
	ctx.strokeStyle = "rgba(214,218,226,0.95)";
	ctx.lineWidth = 3;
	ctx.stroke(teeth);
	ctx.restore();
};

const drawZipFlaps = (ctx: Ctx, col: CoachColors, n: number, y: number) => {
	const g = col.garment;
	for (const s of SIDES) {
		const flap = poly([
			[CX + s * (n + 16), y - 34],
			[CX + s * 10, y - 34],
			[CX + s * 0.5, y + 16],
			[CX + s * (n + 30), y + 12],
		]);
		sidedFill(ctx, flap, mix(g, WHITE, 0.05), s);
		ctx.save();
		ctx.clip(flap);
		const top = poly([
			[CX + s * (n + 20), y - 36],
			[CX + s * 6, y - 36],
			[CX + s * 6, y - 29],
			[CX + s * (n + 20), y - 29],
		]);
		fill(ctx, top, rgba(s > 0 ? mul(col.trim, 0.9) : col.trim));
		ctx.restore();
		line(ctx, flap, rgba(mul(g, 0.45), 0.9), 1.2);
	}
};

const drawZipSlider = (ctx: Ctx, y: number) => {
	fill(
		ctx,
		poly([
			[CX - 4.5, y + 16],
			[CX + 4.5, y + 16],
			[CX + 3.4, y + 30],
			[CX - 3.4, y + 30],
		]),
		"rgba(206,210,218,1)",
	);
};

const drawQuarterZip = (ctx: Ctx, p: Coach, col: CoachColors, frame: Frame) => {
	const n = frame.neck;
	const y = frame.collar;
	const w = shoulderHalf(p);
	const g = col.garment;
	const body = garmentShell(
		(b) => {
			b.moveTo(CX - n - 8, y - 6);
			b.lineTo(CX - 4.5, y - 6);
			b.lineTo(CX, y + 16);
			b.lineTo(CX + 4.5, y - 6);
			b.lineTo(CX + n + 8, y - 6);
		},
		n + 8,
		y - 6,
		w,
	);
	paintShell(ctx, col, body, n, y, w);
	drawZip(ctx, g, y);
	drawZipFlaps(ctx, col, n, y);
	drawZipSlider(ctx, y);
	drawMark(ctx, p, col, y, w);
};

const drawPlacket = (ctx: Ctx, g: Rgb, y: number, buttons: number) => {
	const placket = poly([
		[CX - 8, y + 28],
		[CX + 8, y + 28],
		[CX + 8, y + 96],
		[CX - 8, y + 96],
	]);
	fill(ctx, placket, rgba(mul(g, 0.93)));
	line(ctx, placket, rgba(mul(g, 0.5), 0.8), 1.2);
	for (let i = 0; i < buttons; i++) {
		const by = y + 44 + i * 17;
		fill(ctx, ellipse(CX, by, 3.2, 3.2), rgba(mix(g, WHITE, 0.4)));
		line(ctx, ellipse(CX, by, 3.2, 3.2), rgba(mul(g, 0.5), 0.8), 1);
	}
};

const drawPoloLeaves = (ctx: Ctx, col: CoachColors, n: number, y: number) => {
	const g = col.garment;
	for (const s of SIDES) {
		const leaf = poly([
			[CX + s * (n + 14), y - 24],
			[CX + s * (n + 5), y - 8],
			[CX + s * 3, y + 30],
			[CX + s * 15, y + 42],
			[CX + s * (n + 22), y + 6],
		]);
		sidedFill(ctx, leaf, mix(g, WHITE, 0.07), s);
		ctx.save();
		ctx.clip(leaf);
		const band = new Path2D();
		band.moveTo(CX + s * (n + 22), y + 6);
		band.lineTo(CX + s * 15, y + 42);
		band.lineTo(CX + s * 3, y + 30);
		ctx.lineJoin = "miter";
		ctx.lineCap = "butt";
		ctx.strokeStyle = rgba(s > 0 ? mul(col.trim, 0.9) : col.trim);
		ctx.lineWidth = 8;
		ctx.stroke(band);
		ctx.restore();
		line(ctx, leaf, rgba(mul(g, 0.45), 0.9), 1.2);
	}
};

const drawPolo = (ctx: Ctx, p: Coach, col: CoachColors, frame: Frame) => {
	const n = frame.neck;
	const y = frame.collar;
	const w = shoulderHalf(p);
	const g = col.garment;
	const body = garmentShell(
		(b) => {
			b.moveTo(CX - n - 6, y - 8);
			b.lineTo(CX, y + 32);
			b.lineTo(CX + n + 6, y - 8);
		},
		n + 6,
		y - 8,
		w,
	);
	paintShell(ctx, col, body, n, y, w);
	drawPlacket(ctx, g, y, p.apparel.buttons);
	drawPoloLeaves(ctx, col, n, y);
	drawMark(ctx, p, col, y, w);
};

const drawTee = (ctx: Ctx, p: Coach, col: CoachColors, frame: Frame) => {
	const n = frame.neck;
	const y = frame.collar;
	const w = shoulderHalf(p);
	const neckline = (b: Path2D, first: boolean) => {
		const left: Point = [CX - n - 8, y - 8];
		const right: Point = [CX + n + 8, y - 8];
		if (first) {
			b.moveTo(...left);
		} else {
			b.lineTo(...left);
		}
		b.quadraticCurveTo(CX, y + 52, ...right);
	};
	const body = garmentShell((b) => neckline(b, true), n + 8, y - 8, w);
	paintShell(ctx, col, body, n, y, w);
	const rib = new Path2D();
	neckline(rib, true);
	ctx.lineCap = "butt";
	ctx.strokeStyle = rgba(col.trim);
	ctx.lineWidth = 9;
	ctx.stroke(rib);
	line(ctx, rib, rgba(mul(col.garment, 0.45), 0.6), 1.2);
	drawMark(ctx, p, col, y, w);
};

type Garment = (ctx: Ctx, p: Coach, col: CoachColors, frame: Frame) => void;

const APPAREL: Record<CoachApparel, Garment> = {
	hoodie: drawHoodie,
	zip: drawQuarterZip,
	polo: drawPolo,
	tee: drawTee,
};

export const drawCoachWear = (ctx: Ctx, p: Coach, frame: Frame) =>
	APPAREL[p.apparel.kind](ctx, p, coachColors(p), frame);
