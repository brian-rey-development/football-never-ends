import type { Ctx, Point } from "./types.ts";

type Stroke = { pts: Point[]; butt?: boolean; closed?: boolean };

const DIGIT: Record<string, Stroke[]> = (() => {
	const a = 0.16;
	const [l, r, t, m, b] = [a, 1 - a, a, 0.8, 1.6 - a];
	return {
		0: [
			{
				pts: [
					[l, t],
					[r, t],
					[r, b],
					[l, b],
				],
				closed: true,
			},
		],
		1: [
			{
				pts: [
					[0.24, 0.5],
					[0.58, t],
					[0.58, b],
				],
			},
			{
				pts: [
					[0.3, b],
					[0.86, b],
				],
				butt: true,
			},
		],
		2: [
			{
				pts: [
					[l, 0.48],
					[l, t],
					[r, t],
					[r, m],
					[l, m],
					[l, b],
					[r, b],
				],
			},
		],
		3: [
			{
				pts: [
					[l, 0.44],
					[l, t],
					[r, t],
					[r, b],
					[l, b],
					[l, 1.16],
				],
			},
			{
				pts: [
					[0.46, m],
					[r, m],
				],
				butt: true,
			},
		],
		4: [
			{
				pts: [
					[0.7, b],
					[0.7, t],
					[l, 1.02],
					[r, 1.02],
				],
			},
		],
		5: [
			{
				pts: [
					[r, t],
					[l, t],
					[l, m],
					[r, m],
					[r, b],
					[l, b],
					[l, 1.16],
				],
			},
		],
		6: [
			{
				pts: [
					[r, 0.44],
					[r, t],
					[l, t],
					[l, b],
					[r, b],
					[r, m],
					[l, m],
				],
			},
		],
		7: [
			{
				pts: [
					[l, 0.44],
					[l, t],
					[r, t],
					[r, 0.52],
					[0.44, b],
				],
			},
		],
		8: [
			{
				pts: [
					[l, t],
					[r, t],
					[r, b],
					[l, b],
				],
				closed: true,
			},
			{
				pts: [
					[l, m],
					[r, m],
				],
				butt: true,
			},
		],
		9: [
			{
				pts: [
					[l, 1.16],
					[l, b],
					[r, b],
					[r, t],
					[l, t],
					[l, m],
					[r, m],
				],
			},
		],
	};
})();

const strokeDigit = (ctx: Ctx, digit: string, width: number, color: string) => {
	ctx.strokeStyle = color;
	ctx.lineWidth = width;
	ctx.lineJoin = "bevel";
	for (const part of DIGIT[digit] ?? []) {
		ctx.lineCap = part.butt ? "butt" : "square";
		ctx.beginPath();
		part.pts.forEach(([x, y], i) =>
			i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y),
		);
		if (part.closed) {
			ctx.closePath();
		}
		ctx.stroke();
	}
};

export const drawNumber = (
	ctx: Ctx,
	value: string,
	x: number,
	top: number,
	height: number,
	fill: string,
	outline: string,
	outlineWidth: number,
) => {
	const digits = String(value).split("");
	const unit = height / 1.6;
	const gap = 0.22;
	const total = digits.length + (digits.length - 1) * gap;
	ctx.save();
	ctx.translate(x - (total * unit) / 2, top);
	ctx.scale(unit, unit);
	for (const pass of [0, 1]) {
		digits.forEach((d, i) => {
			ctx.save();
			ctx.translate(i * (1 + gap), 0);
			strokeDigit(
				ctx,
				d,
				pass === 0 ? 0.32 + (outlineWidth * 2) / unit : 0.32,
				pass === 0 ? outline : fill,
			);
			ctx.restore();
		});
	}
	ctx.restore();
};
