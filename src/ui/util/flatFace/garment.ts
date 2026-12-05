import { shoulderTop } from "./body.ts";
import { CX, SIDES, fill, line } from "./canvas.ts";
import { shadeOf } from "./coachMarks.ts";
import { mul, rgba } from "./color.ts";
import type { Ctx, Rgb, Side } from "./types.ts";
import type { CoachColors } from "./coachMarks.ts";

// A U that opens upward, from the top-left through the bottom to the top-right
export const uCurve = (
	path: Path2D,
	a: number,
	top: number,
	bottom: number,
	moveFirst: boolean,
) => {
	const h = bottom - top;
	if (moveFirst) {
		path.moveTo(CX - a, top);
	} else {
		path.lineTo(CX - a, top);
	}
	path.bezierCurveTo(CX - a, top + h * 0.78, CX - a * 0.4, bottom, CX, bottom);
	path.bezierCurveTo(CX + a * 0.4, bottom, CX + a, top + h * 0.78, CX + a, top);
};

// The shoulder rounds into the deltoid inside the frame and the arm hangs from it, narrowing a little toward the cut
const armOut = (path: Path2D, s: Side, y: number, w: number) => {
	path.bezierCurveTo(
		CX + s * w * 0.97,
		y + 22,
		CX + s * w * 1.01,
		y + 44,
		CX + s * w,
		y + 78,
	);
	path.bezierCurveTo(
		CX + s * w * 0.995,
		y + 170,
		CX + s * w * 0.975,
		y + 300,
		CX + s * w * 0.965,
		620,
	);
};

const armIn = (path: Path2D, s: Side, n: number, y: number, w: number) => {
	path.lineTo(CX + s * w * 0.965, 620);
	path.bezierCurveTo(
		CX + s * w * 0.975,
		y + 300,
		CX + s * w * 0.995,
		y + 170,
		CX + s * w,
		y + 78,
	);
	path.bezierCurveTo(
		CX + s * w * 1.01,
		y + 44,
		CX + s * w * 0.97,
		y + 22,
		CX + s * w * 0.86,
		y + 14,
	);
	path.bezierCurveTo(
		CX + s * w * 0.72,
		y - 8,
		CX + s * (n + 34),
		y - 17,
		CX + s * n,
		y,
	);
};

export const garmentShell = (
	head: (path: Path2D) => void,
	n: number,
	y: number,
	w: number,
) => {
	const body = new Path2D();
	head(body);
	shoulderTop(body, 1, n, y, w, 14, 14);
	armOut(body, 1, y, w);
	armIn(body, -1, n, y, w);
	return body;
};

const ARMPIT = 0.74;

const ARMPIT_DROP = 66;

// Where the arm parts from the torso, from the armpit down to the bottom of the frame
const armpitPath = (s: Side, y: number, w: number) => {
	const a = new Path2D();
	a.moveTo(CX + s * w * ARMPIT, y + ARMPIT_DROP);
	a.bezierCurveTo(
		CX + s * w * 0.7,
		y + 120,
		CX + s * w * 0.72,
		y + 220,
		CX + s * w * 0.75,
		620,
	);
	return a;
};

// The arm is the band outside the armpit line, shaded more on the right since the light comes from the left
const armShade = (ctx: Ctx, s: Side, y: number, w: number, g: Rgb) => {
	const band = armpitPath(s, y, w);
	band.lineTo(CX + s * (w + 40), 620);
	band.lineTo(CX + s * (w + 40), y + ARMPIT_DROP - 40);
	band.closePath();
	const grad = ctx.createLinearGradient(CX + s * w * ARMPIT, 0, CX + s * w, 0);
	const dark = s > 0 ? shadeOf(g) : mul(g, 0.86);
	grad.addColorStop(0, rgba(mul(g, s > 0 ? 0.84 : 0.93)));
	grad.addColorStop(0.55, rgba(mul(g, s > 0 ? 0.9 : 0.98)));
	grad.addColorStop(1, rgba(dark));
	ctx.fillStyle = grad;
	ctx.fill(band);
};

// A soft fall-off toward the cut so the bust does not end on a hard color block
const torsoDepth = (ctx: Ctx, y: number) => {
	const grad = ctx.createLinearGradient(0, y + 90, 0, 600);
	grad.addColorStop(0, "rgba(0,0,0,0)");
	grad.addColorStop(1, "rgba(0,0,0,0.13)");
	ctx.fillStyle = grad;
	ctx.fillRect(0, y + 90, 400, 600 - y);
};

const shoulderLight = (ctx: Ctx, y: number, w: number) => {
	const grad = ctx.createRadialGradient(
		CX - w * 0.62,
		y + 10,
		4,
		CX - w * 0.62,
		y + 10,
		70,
	);
	grad.addColorStop(0, "rgba(255,255,255,0.12)");
	grad.addColorStop(1, "rgba(255,255,255,0)");
	ctx.fillStyle = grad;
	ctx.fillRect(CX - w - 10, y - 40, w, 140);
};

export const paintShell = (
	ctx: Ctx,
	col: CoachColors,
	body: Path2D,
	n: number,
	y: number,
	w: number,
) => {
	const g = col.garment;
	fill(ctx, body, rgba(g));
	ctx.save();
	ctx.clip(body);
	for (const s of SIDES) {
		armShade(ctx, s, y, w, g);
	}
	torsoDepth(ctx, y);
	shoulderLight(ctx, y, w);
	for (const s of SIDES) {
		const seam = new Path2D();
		seam.moveTo(CX + s * (n + 14), y + 8);
		seam.quadraticCurveTo(
			CX + s * w * 0.58,
			y + 26,
			CX + s * w * ARMPIT,
			y + ARMPIT_DROP,
		);
		line(ctx, seam, rgba(mul(g, 0.6), 0.45), 1.3);
		line(ctx, armpitPath(s, y, w), rgba(mul(g, 0.42), 0.7), 2);
	}
	ctx.restore();
};

// The right half of every collar part turns from the light like the body does
export const sidedFill = (ctx: Ctx, path: Path2D, color: Rgb, s: Side) =>
	fill(ctx, path, rgba(s > 0 ? mul(color, 0.9) : color));
