import { shoulderHalf, shoulderOut } from "./body.ts";
import { CX, SIDES, fill, line, poly } from "./canvas.ts";
import { mul, rgba } from "./color.ts";
import type { Ctx, Frame, Person, Point, Side } from "./types.ts";

const drawTie = (ctx: Ctx, p: Person, knot: number) => {
	const tie = p.tie ?? p.team[0];
	const tieStripe = p.tieAccent ?? p.team[1];
	const blade = poly([
		[CX - 9, knot + 18],
		[CX + 9, knot + 18],
		[CX + 24, 620],
		[CX - 24, 620],
	]);
	fill(ctx, blade, rgba(tie));
	ctx.save();
	ctx.clip(blade);
	if (p.tieStripe) {
		ctx.lineCap = "butt";
		for (let sy = knot; sy < 660; sy += 26) {
			const stripe = new Path2D();
			stripe.moveTo(CX - 40, sy);
			stripe.lineTo(CX + 40, sy + 40);
			line(ctx, stripe, rgba(tieStripe), 6.5);
		}
	}
	fill(
		ctx,
		poly([
			[CX + 1, knot],
			[CX + 40, knot],
			[CX + 40, 620],
			[CX + 3, 620],
		]),
		"rgba(0,0,0,0.18)",
	);
	ctx.restore();
};

const drawShirtCollar = (
	ctx: Ctx,
	p: Person,
	n: number,
	y: number,
	knot: number,
	withKnot = true,
) => {
	for (const s of SIDES) {
		const leaf = poly([
			[CX + s * (n + 8), y - 12],
			[CX + s * 2, knot + 4],
			[CX + s * 24, knot + 22],
			[CX + s * (n + 14), y + 10],
		]);
		fill(ctx, leaf, rgba(mul(p.shirt, s > 0 ? 0.93 : 1)));
		line(ctx, leaf, "rgba(40,50,70,0.28)", 1);
	}
	if (!withKnot) {
		return;
	}
	fill(
		ctx,
		poly([
			[CX - 12, knot + 2],
			[CX + 12, knot + 2],
			[CX + 9, knot + 22],
			[CX - 9, knot + 22],
		]),
		rgba(mul(p.tie ?? p.team[0], 0.8)),
	);
};

const lapelPoints = (p: Person, s: Side, n: number, y: number): Point[] =>
	p.female
		? [
				[CX + s * (n + 5), y - 16],
				[CX + s * (n + 30), y + 16],
				[CX + s * 64, y + 124],
				[CX + s * 10, 600],
			]
		: [
				[CX + s * (n + 5), y - 16],
				[CX + s * (n + 40), y + 18],
				[CX + s * 92, y + 96],
				[CX + s * 72, y + 108],
				[CX + s * 80, y + 122],
				[CX + s * 10, 600],
			];

const drawJacket = (ctx: Ctx, p: Person, n: number, y: number) => {
	const w = shoulderHalf(p);
	for (const s of SIDES) {
		const jacket = new Path2D();
		jacket.moveTo(CX + s * (n + 5), y - 16);
		shoulderOut(jacket, s, n + 5, y - 16, w, -4, 30);
		jacket.lineTo(CX + s * w, 620);
		jacket.lineTo(CX + s * 10, 620);
		jacket.lineTo(CX + s * 10, 600);
		jacket.closePath();
		fill(ctx, jacket, rgba(mul(p.suit, s > 0 ? 0.78 : 1)));
		const lapel = poly(lapelPoints(p, s, n, y));
		fill(ctx, lapel, rgba(mul(p.suit, s > 0 ? 1.04 : 1.3)));
		line(ctx, lapel, rgba(mul(p.suit, 0.5)), 1.2);
	}
};

export const drawSuit = (ctx: Ctx, p: Person, frame: Frame) => {
	const n = frame.neck + 3;
	const y = frame.collar;
	const open = p.openCollar === true;
	const knot = y + (open ? 16 : 36);
	const shirt = poly([
		[CX - n - 8, y - 12],
		[CX, knot + 6],
		[CX + n + 8, y - 12],
		[CX + 74, 620],
		[CX - 74, 620],
	]);
	fill(ctx, shirt, rgba(p.shirt));
	ctx.save();
	ctx.clip(shirt);
	fill(
		ctx,
		poly([
			[CX + 4, y - 20],
			[CX + 90, y - 20],
			[CX + 90, 620],
			[CX + 12, 620],
		]),
		rgba(mul(p.shirt, 0.9)),
	);
	ctx.restore();
	if (!p.female) {
		if (!open) {
			drawTie(ctx, p, knot);
		}
		drawShirtCollar(ctx, p, n, y, knot, !open);
	}
	drawJacket(ctx, p, n, y);
};
