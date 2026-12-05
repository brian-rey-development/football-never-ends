import { CX, R, SIDES, ellipse, fill, line, soft, spline } from "./canvas.ts";
import { BLACK, WHITE, mix, mul, rgba } from "./color.ts";
import { smileOn } from "./headShape.ts";
import { mulberry32 } from "./random.ts";
import type { BeardKind, Ctx, Palette, Person, Rgb, Side } from "./types.ts";

// A smile lifts the corners and stretches the lips, and a grin parts them over the upper teeth
export const mouthShape = (p: Person) => {
	const yM = p.yN + p.mouthGap;
	const w = p.mouthW * (1 + p.smile * 0.1 + p.open * 0.06);
	const rest = p.corner + (mulberry32(p.strandSeed + 12)() < 0.3 ? 2.4 : 0);
	const lift = (s: Side) => rest + smileOn(p, s) * 7.5;
	const sag = p.smile * 1.6;
	const gape = p.open * p.smile * 9;
	return { yM, w, lift, sag, gape };
};

const mouthPaths = (p: Person) => {
	const { yM, w, lift, sag, gape } = mouthShape(p);
	const corner = (s: Side) => R(s * w, yM - lift(s));
	const top55 = (s: Side) => yM + sag * 0.5 - lift(s) * 0.3 - gape * 0.15;
	const top0 = yM + 0.3 + sag - gape * 0.2;
	const bot55 = (s: Side) =>
		gape ? yM + gape * 0.75 - lift(s) * 0.25 : top55(s);
	const bot0 = gape ? yM + gape : top0;
	const lineAll = [
		corner(-1),
		R(-w * 0.55, top55(-1)),
		R(-w * 0.16, top0 + 0.6),
		R(0, top0),
		R(w * 0.16, top0 + 0.6),
		R(w * 0.55, top55(1)),
		corner(1),
	];
	const bottomLine = gape
		? [
				corner(-1),
				R(-w * 0.55, bot55(-1)),
				R(0, bot0),
				R(w * 0.55, bot55(1)),
				corner(1),
			]
		: lineAll;
	const upperT = p.upper * (1 - p.open * 0.2);
	const lowerT = p.lower * (1 - p.smile * 0.15 - p.open * 0.15);
	const lipTop = [
		corner(-1),
		R(-w * 0.55, top55(-1) - upperT * 0.72),
		R(-w * 0.17, top0 - upperT),
		R(0, top0 - upperT * 0.74),
		R(w * 0.17, top0 - upperT),
		R(w * 0.55, top55(1) - upperT * 0.72),
		corner(1),
	];
	const lipLow = [
		R(w * 0.55, bot55(1) + lowerT * 0.78),
		R(0, bot0 + lowerT),
		R(-w * 0.55, bot55(-1) + lowerT * 0.78),
	];
	const inner = lineAll.slice(1, -1);
	return {
		yM,
		w,
		gape,
		top0,
		bot0,
		chin: bot0 + lowerT,
		corners: [corner(-1), corner(1)],
		mouthLine: spline(lineAll, false),
		upper: spline([...lipTop, ...inner.reverse()]),
		lower: spline([...bottomLine, ...lipLow]),
		opening: gape
			? spline([...lineAll, ...bottomLine.slice(1, -1).reverse()])
			: null,
	};
};

type MouthPaths = ReturnType<typeof mouthPaths>;

const TEETH: Rgb = [242, 238, 230];

const shadeUpperTeeth = (ctx: Ctx, m: MouthPaths) => {
	const shade = ctx.createLinearGradient(0, m.top0 - 3, 0, m.top0 + 4);
	shade.addColorStop(0, "rgba(60,30,24,0.45)");
	shade.addColorStop(1, "rgba(60,30,24,0)");
	ctx.fillStyle = shade;
	ctx.fillRect(CX - m.w - 4, m.top0 - 8, m.w * 2 + 8, 14);
};

const drawTeeth = (ctx: Ctx, c: Palette, m: MouthPaths, opening: Path2D) => {
	fill(ctx, opening, rgba(mix(c.lip, BLACK, 0.75)));
	ctx.save();
	ctx.clip(opening);
	fill(ctx, ellipse(CX, m.top0 - 3, m.w * 0.8, m.gape * 0.62 + 3), rgba(TEETH));
	fill(ctx, ellipse(CX, m.bot0 + 2, m.w * 0.42, 2.6), rgba(mul(TEETH, 0.82)));
	for (const s of SIDES) {
		soft(
			ctx,
			ellipse(CX + s * m.w * 0.95, m.yM, m.w * 0.24, m.gape + 4),
			rgba(mix(c.lip, BLACK, 0.8), 0.9),
			5,
		);
	}
	shadeUpperTeeth(ctx, m);
	ctx.restore();
};

const SOLID_BEARDS: readonly BeardKind[] = [
	"full",
	"goatee",
	"chinstrap",
	"soul",
];

export const drawMouth = (ctx: Ctx, p: Person, c: Palette) => {
	const m = mouthPaths(p);
	if (!SOLID_BEARDS.includes(p.beard)) {
		soft(ctx, ellipse(CX, m.chin + 5, m.w * 0.5, 3.4), rgba(c.cast, 0.6), 4);
	}
	if (m.opening) {
		drawTeeth(ctx, c, m, m.opening);
	}
	fill(ctx, m.upper, rgba(mul(c.lip, 0.8)));
	fill(ctx, m.lower, rgba(c.lip));
	ctx.save();
	ctx.clip(m.lower);
	soft(
		ctx,
		ellipse(CX - 3, m.chin - (m.chin - m.bot0) * 0.45, m.w * 0.34, 2.2),
		rgba(mix(c.lip, WHITE, 0.3), 0.8),
		3,
	);
	ctx.restore();
	const ink = rgba(mix(c.line, BLACK, 0.3));
	if (m.opening) {
		line(ctx, m.mouthLine, ink, 1.2);
	} else {
		line(ctx, m.mouthLine, ink, 1.9);
	}
	m.corners.forEach(([x, y], i) => {
		const s: Side = i === 0 ? -1 : 1;
		const tuck = new Path2D();
		tuck.moveTo(x - s * 2, y - 3.5);
		tuck.quadraticCurveTo(x + s * 3.5, y, x + s * 0.5, y + 5);
		line(ctx, tuck, rgba(c.line, smileOn(p, s) * 0.45), 1.3);
	});
};
