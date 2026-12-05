import { clamp } from "@fne/kernel";
import type { Ctx, Point, Poly, Side } from "./types.ts";

// Flat-illustration portraits drawn on a canvas. Every measurement of a person is continuous and comes from a seed, so the same seed always draws the same person. Geometry lives in a 400 by 600 space with the eye line at y = 257.
export const CX = 200;

export const SIDES: readonly Side[] = [-1, 1];

// Catmull-Rom through the points, as a path.
export const spline = (pts: readonly Point[], closed = true) => {
	const path = new Path2D();
	const [first] = pts;
	if (!first) {
		return path;
	}
	const n = pts.length;
	const at = (i: number): Point =>
		(closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]) ?? first;
	path.moveTo(first[0], first[1]);
	for (let i = 0; i < (closed ? n : n - 1); i++) {
		const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
		path.bezierCurveTo(
			p1[0] + (p2[0] - p0[0]) / 6,
			p1[1] + (p2[1] - p0[1]) / 6,
			p2[0] - (p3[0] - p1[0]) / 6,
			p2[1] - (p3[1] - p1[1]) / 6,
			p2[0],
			p2[1],
		);
	}
	if (closed) {
		path.closePath();
	}
	return path;
};

export const mirror = (half: Poly): Poly => [
	...half,
	...half
		.slice(1, -1)
		.reverse()
		.map(([x, y]): Point => [2 * CX - x, y]),
];

export const segments = (pts: readonly Point[]): [Point, Point][] =>
	pts.slice(1).map((end, i) => [pts[i] ?? end, end]);

export const R = (dx: number, y: number): Point => [CX + dx, y];

export const line = (ctx: Ctx, path: Path2D, color: string, width: number) => {
	ctx.strokeStyle = color;
	ctx.lineWidth = width;
	ctx.lineCap = "round";
	ctx.lineJoin = "round";
	ctx.stroke(path);
};

// Hair and beards are composed off screen one at a time, so every portrait shares a single scratch canvas instead of allocating two or three of its own
let scratch: Ctx | undefined;

const scratchContext = (): Ctx => {
	const context = document.createElement("canvas").getContext("2d");
	if (!context) {
		throw new Error("A 2d canvas context is not available");
	}
	return context;
};

export const layer = (source: Ctx) => {
	scratch ??= scratchContext();
	const { width, height } = source.canvas;
	const canvas = scratch.canvas;
	if (
		canvas.width !== width ||
		canvas.height !== height ||
		typeof scratch.reset !== "function"
	) {
		canvas.width = width;
		canvas.height = height;
	} else {
		scratch.reset();
	}
	scratch.setTransform(source.getTransform());
	return scratch;
};

// Safari has no canvas filter, and a shadow is the one blur every browser draws, so a soft shape is a hard one moved off the page whose shadow lands back where it was. Shadow offsets and blur ignore the transform, hence the conversion to canvas pixels.
const FAR = 4000;

export const soft = (
	ctx: Ctx,
	path: Path2D,
	color: string,
	blur: number,
	rule: "nonzero" | "evenodd" = "nonzero",
) => {
	const m = ctx.getTransform();
	ctx.save();
	ctx.shadowColor = color;
	ctx.shadowBlur = blur * Math.hypot(m.a, m.b);
	ctx.shadowOffsetX = FAR * m.a;
	ctx.shadowOffsetY = FAR * m.b;
	ctx.translate(-FAR, 0);
	ctx.fillStyle = "#000";
	ctx.fill(path, rule);
	ctx.restore();
};

export const stamp = (ctx: Ctx, other: Ctx) => {
	ctx.save();
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.drawImage(other.canvas, 0, 0);
	ctx.restore();
};

export const fill = (
	ctx: Ctx,
	path: Path2D,
	color: string | CanvasGradient,
) => {
	ctx.fillStyle = color;
	ctx.fill(path);
};

export const ellipse = (
	x: number,
	y: number,
	rx: number,
	ry: number,
	rot = 0,
) => {
	const path = new Path2D();
	path.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
	return path;
};

export const poly = (pts: readonly Point[]) => {
	const path = new Path2D();
	pts.forEach(([x, y], i) => (i === 0 ? path.moveTo(x, y) : path.lineTo(x, y)));
	path.closePath();
	return path;
};

export const lens = (
	x0: number,
	y0: number,
	x1: number,
	y1: number,
	bulge: number,
	width: number,
) => {
	const len = Math.hypot(x1 - x0, y1 - y0) || 1;
	const nx = -(y1 - y0) / len;
	const ny = (x1 - x0) / len;
	const mx = (x0 + x1) / 2;
	const my = (y0 + y1) / 2;
	const path = new Path2D();
	path.moveTo(x0, y0);
	path.quadraticCurveTo(
		mx + nx * (bulge + width),
		my + ny * (bulge + width),
		x1,
		y1,
	);
	path.quadraticCurveTo(
		mx + nx * (bulge - width),
		my + ny * (bulge - width),
		x0,
		y0,
	);
	return path;
};
