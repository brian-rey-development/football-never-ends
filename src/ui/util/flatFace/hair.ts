import { CX, R, SIDES, fill, lens, line, segments, spline } from "./canvas.ts";
import { BLACK, mix, rgba } from "./color.ts";
import type { Rng } from "@fne/kernel";
import { STYLES, type HairKind, type HairSpec } from "./hairStyles.ts";
import { sideAt } from "./headShape.ts";
import { lerp } from "./random.ts";
import type { Ctx, Palette, Person, Point, Poly } from "./types.ts";

export type HairGeo = { regions: Path2D[]; outline: Point[]; hl: number };

export const hairGeometry = (p: Person, half: Poly): HairGeo => {
	const style = STYLES[p.style];
	const side = (y: number) => sideAt(half, y);
	const { hw, yT } = p;
	const drape = style.curtain;
	const burn = p.female ? 238 : 270;
	const sideburn = burn > 250;
	const fall = {
		x: hw + style.side + 4,
		inner: p.jaw + 3,
		y: p.yC + (style.back ?? 0),
	};
	const flip = (pts: Point[]): Point[] => pts.map(([x, y]) => [2 * CX - x, y]);
	if (style.crown) {
		const edge = [
			R(side(yT + 52) - 9, yT + 52),
			R(side(210) - 13, 205),
			R(side(244) - 5, 244),
			R(side(burn) - 2, burn),
		];
		const out = [
			R(side(yT + 52) + style.side * 0.6, yT + 50),
			R(side(210) + style.side, 208),
			R(side(244) + style.side * 0.8, 244),
			R(side(burn) + 1, burn),
		];
		const right = [...out, ...edge.reverse()];
		return {
			regions: [spline(right), spline(flip(right))],
			outline: [],
			hl: yT + 40,
		};
	}
	const fringe = drape && p.fringe;
	const round = p.female ? 7 : 0;
	const hl = yT + (p.browY - yT) * (fringe ? 0.6 : p.hairline);
	const edge = drape
		? [
				R(0, hl),
				R(hw * 0.34, hl + (fringe ? 3 : 4)),
				R(hw * 0.62, hl + (fringe ? 10 : 20)),
				R(hw * 0.82, hl + (fringe ? 34 : 50)),
				R(side(250) - 7, 250),
				R(side(292) - 3, 292),
				R(side(p.jawY - 8) + 1, p.jawY - 8),
				R(fall.inner, p.jawY + 14),
				R(fall.inner + 1, fall.y - 26),
			]
		: [
				R(0, hl),
				R(hw * 0.36, hl - 1),
				R(hw * 0.62, hl + 5 + round - p.recede * 30),
				R(hw * 0.8, hl + 20 + round - p.recede * 16),
				R(hw * 0.9, hl + 44),
				...(sideburn ? [R(side(244) - 4, 244)] : []),
				R(side(burn) - 2.5, burn),
			];
	const t = style.top;
	const top = style.flat
		? [
				R(0, yT - t),
				R(hw * 0.5, yT - t),
				R(hw * 0.8, yT - t + 4),
				R(hw * 0.9 + style.side, yT + 30),
			]
		: [
				R(0, yT - t),
				R(hw * 0.3, yT + 2 - t),
				R(hw * 0.58 + style.side * 0.5, yT + 12 - t * 0.86),
				R(hw * 0.84 + style.side * 0.9, yT + 40 - t * 0.4),
			];
	// Long hair frames the face and falls straight to its length, so no strand ends on the cheek
	const lowOut = drape
		? [
				R(fall.x - 3, 250),
				R(fall.x + 1, 320),
				R(fall.x, fall.y - 34),
				R((fall.x + fall.inner) / 2 + 4, fall.y - 6),
			]
		: [
				...(sideburn ? [R(side(244) + style.side * 0.7, 244)] : []),
				R(side(burn) + 1, burn),
			];
	const out = [...top, R(side(205) + style.side, 205), ...lowOut];
	const right = [...out, ...edge.reverse()];
	const left = flip(right.slice(1, -1).reverse());
	return {
		regions: [spline([...right, ...left])],
		outline: [...flip(out.slice(1)).reverse(), ...out].filter(
			([, y]) => y < 246,
		),
		hl,
	};
};

export const scallop = (ctx: Ctx, pts: Point[], r: number, rng: Rng) => {
	for (const [[x0, y0], [x1, y1]] of segments(pts)) {
		const steps = Math.max(
			1,
			Math.round(Math.hypot(x1 - x0, y1 - y0) / (r * 1.2)),
		);
		for (let k = 0; k < steps; k++) {
			ctx.beginPath();
			ctx.arc(
				lerp(x0, x1, k / steps),
				lerp(y0, y1, k / steps),
				r * (0.8 + rng() * 0.45),
				0,
				Math.PI * 2,
			);
			ctx.fill();
		}
	}
};

type Strand = [number, number, number, number, number];
type StrandFor = (p: Person, u: number, hl: number, topY: number) => Strand;

const STRAIGHT: Partial<Record<HairKind, StrandFor>> = {
	swept: (p, u, hl, topY): Strand => [
		CX + (u - 0.1) * p.hw,
		hl - 3,
		CX + (u + 0.42) * p.hw,
		topY + 10 + Math.abs(u + 0.2) * 20,
		-8,
	],
	back: (p, u, hl, topY): Strand => [
		CX + u * p.hw * 0.95,
		hl - 3 + u * u * 18,
		CX + u * p.hw * 0.8,
		topY + 6 + u * u * 26,
		Math.sign(u) * 4,
	],
	forward: (p, u, hl, topY): Strand => [
		CX + u * p.hw * 0.95,
		hl - 3 + u * u * 18,
		CX + u * p.hw * 0.8,
		topY + 6 + u * u * 26,
		Math.sign(u) * 4,
	],
	short: (p, u, hl): Strand => [
		CX + u * p.hw * 0.9,
		hl - 2 + u * u * 14,
		CX + u * p.hw * 0.98,
		hl - 15 + u * u * 14,
		0,
	],
	long: (p, u, hl, topY): Strand => [
		CX + Math.sign(u) * 4,
		topY + 6,
		CX + Math.sign(u) * p.hw * (0.5 + Math.abs(u) * 0.7),
		p.yT + 40 + Math.abs(u) * 120,
		-Math.sign(u) * 14,
	],
};

export const hairDetail = (
	h: Ctx,
	p: Person,
	c: Palette,
	style: HairSpec,
	geo: HairGeo,
	rng: Rng,
) => {
	const { hw, yT } = p;
	const topY = yT - style.top;
	const light = rgba(c.hairLight);
	const strand = STRAIGHT[style.kind];
	h.lineCap = "round";
	h.strokeStyle = light;
	if (style.kind === "curl") {
		h.lineWidth = 2.4;
		h.strokeStyle = rgba(c.hairLight, 0.75);
		for (let i = 0; i < 16; i++) {
			const a = rng() * Math.PI * 2;
			h.beginPath();
			h.arc(
				CX + (rng() * 2 - 1.2) * hw * 0.8,
				lerp(topY + 4, geo.hl - 4, rng()),
				3 + rng() * 2.5,
				a,
				a + 3 + rng(),
			);
			h.stroke();
		}
	} else if (style.kind === "twist") {
		if (style.curtain) {
			const bottom = p.yC + (style.back ?? 0);
			for (const s of SIDES) {
				for (let x = p.jaw - 6; x < hw + style.side + 6; x += 9) {
					const part = new Path2D();
					part.moveTo(CX + s * x, 236);
					part.lineTo(CX + s * (x + 1.5), bottom);
					line(h, part, rgba(mix(p.hair, BLACK, 0.5)), 1.8);
				}
			}
			h.strokeStyle = light;
			h.lineCap = "round";
		}
		h.lineWidth = 3.4;
		for (let i = 0; i < 26; i++) {
			const x = CX + (rng() * 2 - 1.15) * hw * 0.85;
			const y = lerp(topY + 4, geo.hl - 8, rng());
			h.beginPath();
			h.moveTo(x, y);
			h.lineTo(x + (rng() - 0.5) * 3, y + 7);
			h.stroke();
		}
	} else if (style.kind === "wave") {
		h.lineWidth = 1.8;
		h.strokeStyle = rgba(c.hairLight, 0.7);
		for (let r = 14; r < 130; r += 10) {
			h.beginPath();
			h.arc(CX, yT + 58, r, 0, Math.PI * 2);
			h.stroke();
		}
	} else if (style.kind === "rows") {
		for (let i = -6; i <= 6; i++) {
			const part = new Path2D();
			part.moveTo(CX + i * hw * 0.17, geo.hl + Math.abs(i) * 5 + 30);
			part.quadraticCurveTo(
				CX + i * hw * 0.15,
				yT + 30,
				CX + i * hw * 0.07,
				yT - 8,
			);
			line(h, part, rgba(mix(p.skin, BLACK, 0.3)), 1.7);
		}
	} else if (strand) {
		for (let i = 0; i < 5; i++) {
			const u = lerp(-0.62, 0.5, i / 4) + (rng() - 0.5) * 0.1;
			const [x0, y0, x1, y1, bulge] = strand(p, u, geo.hl, topY);
			fill(
				h,
				lens(
					x0,
					y0,
					x1,
					y1,
					bulge,
					style.kind === "short" ? 1.6 : 3 + rng() * 2.4,
				),
				u < 0.2 ? light : rgba(mix(p.hair, BLACK, 0.5)),
			);
		}
	}
};
