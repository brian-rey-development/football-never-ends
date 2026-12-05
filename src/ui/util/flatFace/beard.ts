import {
	CX,
	R,
	ellipse,
	fill,
	layer,
	mirror,
	spline,
	stamp,
} from "./canvas.ts";
import { BLACK, mix, rgba } from "./color.ts";
import { jawMid, sideAt } from "./headShape.ts";
import { lerp, mulberry32 } from "./random.ts";
import { shadePlane } from "./skinLight.ts";
import type { BeardKind, Ctx, Palette, Person, Poly } from "./types.ts";

type BeardSpec = { alpha?: number; long?: number };

const BEARDS: Record<BeardKind, BeardSpec> = {
	none: {},
	shadow: { alpha: 0.1 },
	stubble: { alpha: 0.2 },
	full: { long: 1 },
	goatee: { long: 0.6 },
	chinstrap: { long: 0.3 },
	mustache: { long: 0 },
	soul: { long: 0.4 },
};

const beardRegion = (p: Person, half: Poly) => {
	const { yN, yC, noseW, mouthW, hw, jaw, jawY, chinW } = p;
	const yM = yN + p.mouthGap;
	const def = BEARDS[p.beard];
	const drop = (def.long ?? 0) * p.beardLen;
	const sb = sideAt(half, 272);
	if (p.beard === "mustache") {
		return spline([
			R(-mouthW - 7, yM + 1),
			R(-noseW - 2, yN + 5),
			R(0, yN + 8),
			R(noseW + 2, yN + 5),
			R(mouthW + 7, yM + 1),
			R(mouthW * 0.5, yM - p.upper + 2),
			R(0, yM - p.upper * 0.5),
			R(-mouthW * 0.5, yM - p.upper + 2),
		]);
	}
	if (p.beard === "goatee") {
		return spline(
			mirror([
				R(0, yN + 9),
				R(noseW + 3, yN + 6),
				R(mouthW + 9, yM - 7),
				R(mouthW + 10, yM + 15),
				R(chinW + 5, yC + drop * 0.4 - 6),
				R(0, yC + 2 + drop * 0.8),
			]),
		);
	}
	if (p.beard === "soul") {
		return spline(
			mirror([
				R(0, yM + p.lower + 4),
				R(chinW * 0.3, yM + p.lower + 8),
				R(chinW * 0.5, yC - 12),
				R(chinW * 0.36, yC + drop * 0.5 - 3),
				R(0, yC + drop * 0.6),
			]),
		);
	}
	const cheek = lerp(yN - 6, yN + 14, mulberry32(p.strandSeed + 2)());
	const pad = def.alpha ? 14 : 2;
	return spline(
		mirror([
			R(0, yN + 9),
			R(noseW + 4, yN + 6),
			R(mouthW + 15, yM - 11),
			R(hw * 0.8, cheek),
			R(sb - 1, 272),
			R(sideAt(half, 300) + pad, 300),
			R(jaw + pad + drop * 0.1, jawY),
			R(jawMid(p) + pad + drop * 0.2, (jawY + yC) / 2 + 3 + drop * 0.4),
			R(chinW + pad, yC - 7 + drop * 0.8 + pad * 0.5),
			R(0, yC + pad + drop),
		]),
	);
};

const paintBeard = (
	ctx: Ctx,
	p: Person,
	c: Palette,
	half: Poly,
	head: Path2D,
) => {
	const def = BEARDS[p.beard];
	const region = beardRegion(p, half);
	const b = layer(ctx);
	fill(b, region, rgba(mix(p.hair, BLACK, 0.1)));
	if (p.beard === "chinstrap") {
		b.globalCompositeOperation = "destination-out";
		fill(
			b,
			ellipse(CX, p.yN + p.mouthGap - 16, p.hw * 0.62, (p.yC - p.yN) * 0.56),
			"#000",
		);
	}
	b.globalCompositeOperation = "source-atop";
	fill(b, shadePlane(p), rgba(c.hairDark));
	ctx.save();
	if (def.alpha) {
		ctx.clip(head);
	}
	ctx.globalAlpha = def.alpha ?? 1;
	stamp(ctx, b);
	ctx.restore();
};

const UNDER_STUBBLE: readonly BeardKind[] = ["goatee", "mustache", "soul"];

export const drawBeard = (
	ctx: Ctx,
	p: Person,
	c: Palette,
	half: Poly,
	head: Path2D,
) => {
	if (p.beard === "none") {
		return;
	}
	if (p.underStubble && UNDER_STUBBLE.includes(p.beard)) {
		paintBeard(ctx, { ...p, beard: "shadow" }, c, half, head);
	}
	paintBeard(ctx, p, c, half, head);
};
