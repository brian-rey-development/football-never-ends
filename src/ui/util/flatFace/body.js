import { CX, INK_W, fill, line, poly } from "./canvas.js";
import { WHITE, mix, mul, rgba } from "./color.js";
import { drawNumber } from "./numerals.js";

export const neckPath = (frame, top) => {
	const n = frame.neck;
	const neck = new Path2D();
	neck.moveTo(CX - n, top);
	neck.lineTo(CX + n, top);
	neck.quadraticCurveTo(
		CX + n + 2,
		frame.collar - 24,
		CX + n + 34,
		frame.collar + 16,
	);
	neck.lineTo(CX + n + 34, frame.collar + 90);
	neck.lineTo(CX - n - 34, frame.collar + 90);
	neck.lineTo(CX - n - 34, frame.collar + 16);
	neck.quadraticCurveTo(CX - n - 2, frame.collar - 24, CX - n, top);
	return neck;
};

export const drawNeck = (ctx, p, c, frame, head, inHead, shape = neckPath) => {
	const neck = shape(frame, frame.y(p.jawY - 30));
	fill(ctx, neck, rgba(c.base));
	ctx.save();
	ctx.clip(neck);
	fill(
		ctx,
		poly([
			[CX + frame.neck * 0.42, 0],
			[CX + 300, 0],
			[CX + 300, 620],
			[CX + frame.neck * 0.3, 620],
		]),
		rgba(c.shadow),
	);
	inHead(() => {
		ctx.translate(2, 17);
		fill(ctx, head, rgba(c.cast));
	});
	for (const s of [-1, 1]) {
		const cord = new Path2D();
		cord.moveTo(CX + s * frame.neck * 0.8, frame.chin - 6);
		cord.quadraticCurveTo(
			CX + s * frame.neck * 0.45,
			frame.collar - 8,
			CX + s * 9,
			frame.collar + 30,
		);
		line(ctx, cord, rgba(c.cast, 0.75), 1.6);
	}
	ctx.restore();
	if (p.ink) {
		line(ctx, neck, rgba(c.line), INK_W);
	}
};

// The bust ends inside the canvas on both sides, so a portrait needs no backdrop behind it
const SHOULDERS = {
	player: { male: 186, female: 166 },
	gm: { male: 184, female: 158 },
	owner: { male: 184, female: 158 },
	coach: { male: 176, female: 152 },
};

export const shoulderHalf = (p) =>
	SHOULDERS[p.role][p.female ? "female" : "male"];

export const shoulderTop = (path, s, n, y, w, lift = 17, drop = 14) => {
	path.bezierCurveTo(
		CX + s * (n + 34),
		y - lift,
		CX + s * w * 0.72,
		y - lift + 9,
		CX + s * w * 0.86,
		y + drop,
	);
};

export const shoulderOut = (path, s, n, y, w, lift = 17, drop = 14) => {
	shoulderTop(path, s, n, y, w, lift, drop);
	path.bezierCurveTo(
		CX + s * w * 0.97,
		y + drop + 12,
		CX + s * w,
		y + drop + 48,
		CX + s * w,
		y + drop + 106,
	);
};

const shoulderIn = (path, s, n, y, w) => {
	path.bezierCurveTo(
		CX + s * w,
		y + 62,
		CX + s * w * 0.97,
		y + 26,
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

export const farFrom = (a, b) =>
	Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 150;

export const drawJersey = (ctx, p, frame) => {
	const [base, trim, accent] = p.team;
	const dark = mix(mul(base, 0.74), [8, 14, 44], 0.14);
	const n = frame.neck + 6;
	const y = frame.collar;
	const vee = y + 48;
	const w = shoulderHalf(p);
	const body = new Path2D();
	body.moveTo(CX - n, y);
	body.lineTo(CX, vee);
	body.lineTo(CX + n, y);
	shoulderOut(body, 1, n, y, w);
	body.lineTo(CX + w, 620);
	body.lineTo(CX - w, 620);
	body.lineTo(CX - w, y + 120);
	shoulderIn(body, -1, n, y, w);
	fill(ctx, body, rgba(base));
	ctx.save();
	ctx.clip(body);
	const yoke = new Path2D();
	for (const s of [-1, 1]) {
		yoke.moveTo(CX + s * n, y);
		shoulderTop(yoke, s, n, y, w);
	}
	ctx.lineCap = "butt";
	line(ctx, yoke, rgba(mix(base, WHITE, 0.12)), 16);
	fill(
		ctx,
		poly([
			[CX + w * 0.8, y - 60],
			[CX + w * 0.71, y + 80],
			[CX + w * 0.8, 620],
			[CX + w + 60, 620],
			[CX + w + 60, y - 60],
		]),
		rgba(dark),
	);
	if (p.stripes) {
		for (const s of [-1, 1]) {
			for (const [k, color] of [
				[0, trim],
				[1, accent],
			]) {
				const stripe = new Path2D();
				stripe.moveTo(CX + s * (w * 0.78 + k * 14), y - 30);
				stripe.quadraticCurveTo(
					CX + s * (w * 0.92 + k * 14),
					y + 30,
					CX + s * (w * 0.87 + k * 14),
					y + 130,
				);
				ctx.lineCap = "butt";
				line(ctx, stripe, rgba(s > 0 ? mul(color, 0.82) : color), 10);
			}
		}
	}
	for (const s of [-1, 1]) {
		const seam = new Path2D();
		seam.moveTo(CX + s * (n + 8), y + 4);
		seam.quadraticCurveTo(CX + s * w * 0.63, y + 46, CX + s * w * 0.9, y + 140);
		line(ctx, seam, rgba(mul(base, 0.6), 0.55), 1.4);
	}
	const outline = farFrom(trim, accent) ? trim : mul(base, 0.5);
	if (p.number !== undefined) {
		drawNumber(
			ctx,
			p.number,
			CX,
			y + 112,
			104,
			rgba(accent),
			rgba(outline),
			3.5,
		);
	}
	ctx.restore();
	const band = new Path2D();
	band.moveTo(CX - n - 1, y - 1);
	band.lineTo(CX, vee);
	band.lineTo(CX + n + 1, y - 1);
	ctx.lineJoin = "miter";
	ctx.lineCap = "butt";
	const collar = farFrom(trim, base) ? trim : accent;
	ctx.strokeStyle = rgba(collar);
	ctx.lineWidth = 13;
	ctx.stroke(band);
	ctx.strokeStyle = rgba(base);
	ctx.lineWidth = 3;
	ctx.stroke(band);
	if (p.ink) {
		line(ctx, body, rgba(mul(base, 0.4)), INK_W);
	}
};
