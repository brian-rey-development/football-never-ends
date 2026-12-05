import { clamp } from "@fne/kernel";
import { CX, ellipse, fill, line, soft, spline } from "./canvas.ts";
import { BLACK, WHITE, mix, mul, rgba } from "./color.ts";
import { smileOn } from "./headShape.ts";
import { lerp } from "./random.ts";
import type { Ctx, Palette, Person, Point, Rgb, Side } from "./types.ts";

const eyeGeom = (p: Person, s: Side) => {
	const ex = CX + s * p.eyeDx;
	const w = p.eyeW;
	const yE = 257;
	const squint = smileOn(p, s);
	const up = (p.monolid ? p.eyeUp * 0.82 : p.eyeUp) * (1 - squint * 0.07);
	const lowLid = p.eyeLow * (1 - squint * 0.22);
	const inner: Point = [ex - s * w * 0.5, yE + 1.6];
	const outer: Point = [ex + s * w * 0.5, yE - p.eyeTilt];
	const u0: Point = [ex - s * w * 0.24, yE - up * 1.42];
	const u1: Point = [ex + s * w * 0.22, yE - up * 1.36 - p.eyeTilt * 0.6];
	const l0: Point = [ex + s * w * 0.2, yE + lowLid * 1.36 - p.eyeTilt * 0.4];
	const l1: Point = [ex - s * w * 0.22, yE + lowLid * 1.3];
	const shape = new Path2D();
	shape.moveTo(...inner);
	shape.bezierCurveTo(...u0, ...u1, ...outer);
	shape.bezierCurveTo(...l0, ...l1, ...inner);
	const lid = new Path2D();
	lid.moveTo(...inner);
	lid.bezierCurveTo(...u0, ...u1, outer[0] + s * 2.2, outer[1] - 0.8);
	const low = new Path2D();
	low.moveTo(outer[0], outer[1]);
	low.bezierCurveTo(...l0, ...l1, ex - s * w * 0.3, yE + lowLid * 0.9);
	return {
		ex,
		yE,
		w,
		up,
		lowLid,
		squint,
		inner,
		outer,
		u0,
		u1,
		shape,
		lid,
		low,
	};
};

type EyeGeom = ReturnType<typeof eyeGeom>;

const SCLERA: Rgb = [247, 242, 236];

const IRIS_R = 10.2;

const irisFill = (ctx: Ctx, p: Person, ix: number, iy: number) => {
	const grad = ctx.createRadialGradient(ix, iy + 2.5, 0.5, ix, iy, IRIS_R);
	grad.addColorStop(0, rgba(mix(p.iris, WHITE, 0.32)));
	grad.addColorStop(0.5, rgba(p.iris));
	grad.addColorStop(0.82, rgba(mix(p.iris, BLACK, 0.3)));
	grad.addColorStop(1, rgba(mix(p.iris, BLACK, 0.72)));
	return grad;
};

const drawEyeball = (ctx: Ctx, p: Person, c: Palette, e: EyeGeom, s: Side) => {
	ctx.save();
	ctx.clip(e.shape);
	ctx.fillStyle = rgba(mul(SCLERA, s > 0 ? 0.94 : 1));
	ctx.fillRect(e.ex - 30, e.yE - 20, 60, 40);
	soft(ctx, ellipse(e.inner[0], e.inner[1], 7, 7), rgba(c.cast, 0.45), 6);
	soft(ctx, ellipse(e.outer[0], e.outer[1], 7, 7), rgba(c.cast, 0.35), 6);
	const ix = e.ex + s * 0.4;
	const iy = e.yE - 2;
	fill(ctx, ellipse(ix, iy, IRIS_R, IRIS_R), irisFill(ctx, p, ix, iy));
	fill(ctx, ellipse(ix, iy, 3.9, 3.9), "#0b0808");
	const lidShade = ctx.createLinearGradient(0, e.yE - e.up * 1.3, 0, e.yE + 1);
	lidShade.addColorStop(0, `rgba(40,20,14,${lerp(0.55, 0.3, p.tone)})`);
	lidShade.addColorStop(1, "rgba(40,20,14,0)");
	ctx.fillStyle = lidShade;
	ctx.fillRect(e.ex - 30, e.yE - 20, 60, 21);
	fill(ctx, ellipse(ix - 3.4, iy - 3.3, 2.5, 2.5), "rgba(255,255,255,0.95)");
	fill(ctx, ellipse(ix + 3.6, iy + 2.6, 1.1, 1.1), "rgba(255,255,255,0.7)");
	ctx.restore();
};

export const drawEye = (ctx: Ctx, p: Person, c: Palette, s: Side) => {
	const e = eyeGeom(p, s);
	const age = clamp((p.age - 26) / 40, 0, 1);
	soft(
		ctx,
		ellipse(e.ex, e.yE - e.up - 3, e.w * 0.55, 5.5),
		rgba(c.cast, 0.55),
		5,
	);
	drawEyeball(ctx, p, c, e, s);
	line(ctx, e.lid, rgba(mix(c.line, BLACK, 0.65)), p.female ? 4.2 : 3.2);
	if (p.female) {
		const lash = new Path2D();
		lash.moveTo(e.outer[0] - s * 3, e.outer[1] - 1.5);
		lash.quadraticCurveTo(
			e.outer[0] + s * 3,
			e.outer[1] - 2,
			e.outer[0] + s * 7.5,
			e.outer[1] - 5.5,
		);
		line(ctx, lash, rgba(mix(c.line, BLACK, 0.65)), 2.4);
	}
	line(ctx, e.low, rgba(c.line, 0.6), 1.2);
	if (!p.monolid) {
		const crease = new Path2D();
		crease.moveTo(e.inner[0] + s * 5, e.inner[1] - p.crease - 3);
		crease.bezierCurveTo(
			e.u0[0],
			e.u0[1] - p.crease,
			e.u1[0],
			e.u1[1] - p.crease,
			e.outer[0] + s * 2,
			e.outer[1] - p.crease * 0.7,
		);
		line(ctx, crease, rgba(c.line, 0.5), 1.2);
	}
	// A smile pushes the cheek up into the lower lid
	const cheekLine = new Path2D();
	cheekLine.moveTo(e.ex - s * e.w * 0.3, e.yE + e.lowLid + 6);
	cheekLine.quadraticCurveTo(
		e.ex + s * e.w * 0.08,
		e.yE + e.lowLid + 9 - e.squint * 1.5,
		e.ex + s * e.w * 0.46,
		e.yE + e.lowLid + 2,
	);
	line(ctx, cheekLine, rgba(c.line, e.squint * 0.3 + age * 0.25), 1.1);
	if (p.age > 40 || e.squint > 0.7) {
		const depth = Math.max(clamp((p.age - 40) / 50, 0, 0.45), e.squint * 0.25);
		for (const k of [0, 1]) {
			const crow = new Path2D();
			crow.moveTo(e.outer[0] + s * 5, e.outer[1] + k * 3);
			crow.lineTo(e.outer[0] + s * 11, e.outer[1] - 2 + k * 6.5);
			line(ctx, crow, rgba(c.line, depth * (p.female ? 0.5 : 1)), 1);
		}
	}
};

export const drawBrow = (ctx: Ctx, p: Person, s: Side) => {
	const x0 = CX + s * p.browGap;
	const lift = p.smile * p.browLift + (p.smirk === s ? 2.5 : 0);
	const y0 = p.browY + p.browTilt * 0.6 + s * p.browSkew - lift;
	const p0: Point = [x0, y0 + 1];
	const p1: Point = [x0 + s * p.browLen * 0.6, y0 - p.browArch * 2.2];
	const p2: Point = [x0 + s * p.browLen, y0 + 3 - p.browTilt];
	const at = (k: number): Point => [
		(1 - k) ** 2 * p0[0] + 2 * (1 - k) * k * p1[0] + k * k * p2[0],
		(1 - k) ** 2 * p0[1] + 2 * (1 - k) * k * p1[1] + k * k * p2[1],
	];
	const thick = (k: number) =>
		p.browThick * 1.08 * (1 - 0.74 * k ** 1.4) * (k < 0.08 ? 0.8 : 1);
	const topEdge: Point[] = [];
	const lowEdge: Point[] = [];
	for (let i = 0; i <= 8; i++) {
		const [x, y] = at(i / 8);
		topEdge.push([x, y - thick(i / 8) / 2]);
		lowEdge.push([x, y + thick(i / 8) / 2]);
	}
	const brow = spline([...topEdge, ...lowEdge.reverse()]);
	const color = mix(p.browColor, BLACK, 0.12);
	soft(ctx, brow, rgba(color, 0.6), 2.5);
	fill(ctx, brow, rgba(color, 0.9));
};
