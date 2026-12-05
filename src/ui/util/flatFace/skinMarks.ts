import { clamp } from "@fne/kernel";
import { CX, SIDES, ellipse, fill, line, soft } from "./canvas.ts";
import { mix, rgba } from "./color.ts";
import { smileOn } from "./headShape.ts";
import { mouthShape } from "./mouth.ts";
import { gauss, mulberry32 } from "./random.ts";
import type { Ctx, Palette, Person } from "./types.ts";

export const drawAgeLines = (ctx: Ctx, p: Person, c: Palette) => {
	const age = clamp((p.age - 26) / 42, 0, 1);
	const soften = p.female ? 0.4 : 1;
	const { yM, w, lift } = mouthShape(p);
	for (const s of SIDES) {
		const pull = smileOn(p, s);
		const fold = new Path2D();
		fold.moveTo(CX + s * (p.noseW + 3), p.yN - 6);
		fold.quadraticCurveTo(
			CX + s * (w + 10 + pull * 4),
			p.yN + 10 - pull * 3,
			CX + s * (w + 7 + pull * 2),
			yM + 4 - lift(s) * 0.4,
		);
		soft(ctx, fold, rgba(c.cast, pull * 0.35), 5);
		line(
			ctx,
			fold,
			rgba(c.line, (0.06 + age * 0.45 + pull * 0.3) * soften),
			1.3,
		);
	}
	if (p.age < (p.female ? 50 : 38)) {
		return;
	}
	const rng = mulberry32(p.strandSeed + 5);
	for (let i = 0; i < 3; i++) {
		const y = p.browY - 22 - i * 12 + rng() * 3;
		const w = 30 + rng() * 12;
		const wrinkle = new Path2D();
		wrinkle.moveTo(CX - w, y + 1);
		wrinkle.quadraticCurveTo(CX, y - 2.5, CX + w, y + 1);
		line(
			ctx,
			wrinkle,
			rgba(c.line, clamp((p.age - 38) / 55, 0, 0.4) * soften),
			1.1,
		);
	}
};

export const drawMarks = (ctx: Ctx, p: Person, c: Palette) => {
	const rng = mulberry32(p.strandSeed + 9);
	if (p.freckles) {
		for (let i = 0; i < 70; i++) {
			fill(
				ctx,
				ellipse(
					CX + gauss(rng) * p.hw * 0.4,
					p.yN - 22 + gauss(rng) * 14,
					1,
					1,
				),
				rgba(mix(p.skin, [150, 84, 50], 0.6), 0.5),
			);
		}
	}
	if (p.mole) {
		fill(ctx, ellipse(CX + p.mole[0], p.mole[1], 1.6, 1.6), rgba(c.line, 0.8));
	}
	if (p.role === "player" && mulberry32(p.strandSeed + 11)() < 0.07) {
		for (const s of SIDES) {
			const bar = new Path2D();
			bar.roundRect(CX + s * p.eyeDx - 14, 257 + p.eyeLow + 9, 28, 7.5, 3.5);
			fill(ctx, bar, "rgba(22,22,24,0.9)");
		}
	}
};
