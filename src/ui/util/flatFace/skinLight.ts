import { CX, R, SIDES, ellipse, soft, spline } from "./canvas.ts";
import { mix, rgba } from "./color.ts";
import { smileOn } from "./headShape.ts";
import { lerp } from "./random.ts";
import type { Ctx, Palette, Person, Rgb } from "./types.ts";

// Soft light over the flat tones: the key light from the viewer's left catches the forehead, the nose bridge and the cheekbones, and the eye sockets and the underside of the jaw fall into shade
const BLUSH: Rgb = [214, 92, 78];

export const drawLight = (ctx: Ctx, p: Person, c: Palette, head: Path2D) => {
	soft(ctx, shadePlane(p), rgba(c.shadow), 10);
	const around = new Path2D();
	around.rect(CX - 300, -200, 600, 900);
	around.addPath(head);
	soft(ctx, around, rgba(c.cast, 0.7), 20, "evenodd");
	soft(ctx, ellipse(CX - 8, p.yT + 52, p.hw * 0.5, 36), rgba(c.light, 0.5), 24);
	for (const s of SIDES) {
		soft(
			ctx,
			ellipse(CX + s * (p.eyeDx + 2), 249, p.eyeW * 0.62, 10),
			rgba(c.cast, (s < 0 ? 0.28 : 0.4) * (1 - p.tone * 0.7)),
			9,
		);
	}
	soft(ctx, ellipse(CX - 3, p.yN - 36, 3.4, 15), rgba(c.light, 0.6), 4);
	soft(ctx, ellipse(CX, p.yC + 10, p.chinW * 1.8, 16), rgba(c.cast, 0.5), 12);
	soft(ctx, ellipse(CX + 4, p.yN + 5, p.noseW * 0.8, 4), rgba(c.cast, 0.55), 4);
};

// A smile lifts and rounds the cheeks, and warm blood shows through them
export const drawCheeks = (ctx: Ctx, p: Person, c: Palette) => {
	const warmth = lerp(0.16, 0.05, p.tone) * (p.female ? 1.4 : 1);
	const blush = mix(p.skin, BLUSH, 0.6);
	for (const s of SIDES) {
		const pull = smileOn(p, s);
		const x = CX + s * (p.mouthW + 15);
		const y = p.yN - 6 - pull * 4;
		soft(
			ctx,
			ellipse(x, y, 26, 17),
			rgba(blush, warmth * (1 + pull * 0.5)),
			20,
		);
		soft(
			ctx,
			ellipse(x - s * 3, y - 8, 11, 6.5),
			rgba(c.light, (0.25 + pull * 0.3) * (s < 0 ? 1 : 0.5)),
			7,
		);
	}
};

// The plane of the face that turns away from the key light.
export const shadePlane = (p: Person) => {
	const { hw, yT, yC, jaw, jawY, chinW } = p;
	const path = spline(
		[
			R(hw * 0.62, yT - 70),
			R(hw * 0.76, yT + 50),
			R(hw * 0.84, 212),
			R(hw * 0.9, 256),
			R(hw * 0.78, 292),
			R(hw * 0.66, 326),
			R(jaw * 0.8, jawY + 4),
			R(chinW * 1.15, yC - 17),
			R(chinW * 0.8, yC + 40),
		],
		false,
	);
	path.lineTo(CX + hw + 120, yC + 40);
	path.lineTo(CX + hw + 120, yT - 70);
	path.closePath();
	return path;
};
