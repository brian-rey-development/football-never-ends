import { CX, SIDES, fill, line, poly } from "./canvas.ts";
import { hexToRgb, rgba } from "./color.ts";
import { drawChestMarks } from "./kitMarks.ts";
import { drawNumber } from "./numerals.ts";
import type {
	Ctx,
	Frame,
	Kit,
	KitGeometry,
	Palette,
	Person,
	Point,
	Side,
} from "./types.ts";

// A kit is a rendered jersey from a sprite, and its geometry is measured in the sprite's own pixels by the sprite builder
export const KIT = {
	scale: 1.85,
	// The share of the collar opening a neck may fill above the collar
	neckShare: 0.86,
	neckFlare: 22,
	neckDepth: 90,
	// Above the canvas collar line, so the jersey's shoulders sit where the vector jersey's do
	lift: 14,
	numberOutline: 2.2,
	// A close bust, from the hair down to the number, so only the start of the arms shows
	zoom: 1,
	rise: 36,
	// The geometry's band of plain torso above the hem repeats below it, so the jersey runs past the frame for any neck length
	torsoRepeats: 3,
};

const ARM_BULGE = 1;

const ARM_ELBOW_IN = 9;

export const kitPoint = (
	frame: Frame,
	g: KitGeometry,
	s: Side,
	d: number,
	y: number,
): Point => [
	CX + s * d * KIT.scale,
	frame.collar - KIT.lift + (y - g.openingTop) * KIT.scale,
];

const armPath = (frame: Frame, g: KitGeometry, s: Side) => {
	const ARM = g.arm;
	const at = (d: number, y: number) => kitPoint(frame, g, s, d, y);
	const [ox, oy] = at(ARM.outer, ARM.cuffOuterY - 12);
	const [ix, iy] = at(ARM.inner, ARM.cuffInnerY - 12);
	const [bx, by] = at(ARM.outer + ARM_BULGE, ARM.cuffOuterY + 40);
	const [ex, ey] = at(ARM.outer - ARM_ELBOW_IN, ARM.cuffOuterY + 150);
	const [jx, jy] = at(ARM.inner - 4, ARM.cuffOuterY + 150);
	const path = new Path2D();
	path.moveTo(ox, oy);
	path.quadraticCurveTo(bx, by, ex, ey);
	path.lineTo(jx, jy);
	path.lineTo(ix, iy);
	path.closePath();
	return path;
};

const drawArm = (
	ctx: Ctx,
	c: Palette,
	frame: Frame,
	g: KitGeometry,
	s: Side,
) => {
	const ARM = g.arm;
	const arm = armPath(frame, g, s);
	fill(ctx, arm, rgba(c.base));
	ctx.save();
	ctx.clip(arm);
	// The key light comes from the viewer's left, as on the face
	const [midX] = kitPoint(frame, g, s, (ARM.outer + ARM.inner) / 2, 0);
	const shadeFrom = s > 0 ? midX - 14 : midX + 8;
	fill(
		ctx,
		poly([
			[shadeFrom, 0],
			[CX + s * 400, 0],
			[CX + s * 400, 700],
			[shadeFrom + s * 6, 700],
		]),
		rgba(c.shadow),
	);
	const [, cuffY] = kitPoint(frame, g, s, 0, ARM.cuffOuterY);
	const sleeveShadow = ctx.createLinearGradient(0, cuffY, 0, cuffY + 70);
	sleeveShadow.addColorStop(0, rgba(c.cast, 0.85));
	sleeveShadow.addColorStop(1, rgba(c.cast, 0));
	ctx.fillStyle = sleeveShadow;
	ctx.fillRect(CX - 400, cuffY - 20, 800, 90);
	const [bx, by] = kitPoint(frame, g, s, ARM.outer - 16, ARM.cuffOuterY + 46);
	const [ex, ey] = kitPoint(frame, g, s, ARM.outer - 20, ARM.cuffOuterY + 130);
	const biceps = new Path2D();
	biceps.moveTo(bx, by);
	biceps.quadraticCurveTo(bx - s * 10, (by + ey) / 2, ex, ey);
	line(ctx, biceps, rgba(c.cast, 0.6), 1.6);
	ctx.restore();
};

// The real jersey's shoulders slope away from the collar, so this neck drops straight from the jaw and widens only to fill the collar opening, where the drawn jersey's shoulders hide a trapezius
export const kitNeckPath = (g: KitGeometry) => (frame: Frame, top: number) => {
	const opening = g.openingHalf * KIT.scale;
	const n = Math.min(frame.neck, opening * KIT.neckShare);
	const [, collarTop] = kitPoint(frame, g, 1, 0, g.openingTop);
	const flareFrom = collarTop - KIT.neckFlare;
	const bottom = collarTop + KIT.neckDepth;
	const neck = new Path2D();
	neck.moveTo(CX - n, top);
	neck.lineTo(CX + n, top);
	neck.lineTo(CX + n, flareFrom);
	neck.quadraticCurveTo(CX + n, collarTop, CX + opening, collarTop + 6);
	neck.lineTo(CX + opening, bottom);
	neck.lineTo(CX - opening, bottom);
	neck.lineTo(CX - opening, collarTop + 6);
	neck.quadraticCurveTo(CX - n, collarTop, CX - n, flareFrom);
	neck.closePath();
	return neck;
};

export const drawKit = (
	ctx: Ctx,
	p: Person,
	c: Palette,
	frame: Frame,
	kit: Kit,
) => {
	const g = kit.geometry;
	for (const s of SIDES) {
		drawArm(ctx, c, frame, g, s);
	}
	const [sx, sy, sw, sh] = kit.cell;
	const res = kit.resolution;
	const [x, y] = kitPoint(frame, g, -1, g.axisX, 0);
	const band = g.torsoBottom - g.torsoTop;
	const width = (sw / res) * KIT.scale;
	for (let i = 1; i <= KIT.torsoRepeats; i++) {
		ctx.drawImage(
			kit.image,
			sx,
			sy + g.torsoTop * res,
			sw,
			band * res,
			x,
			y + (g.torsoTop + i * band) * KIT.scale,
			width,
			band * KIT.scale,
		);
	}
	ctx.drawImage(kit.image, sx, sy, sw, sh, x, y, width, (sh / res) * KIT.scale);
	if (kit.marks) {
		drawChestMarks(ctx, frame, g, kit.marks, rgba(hexToRgb(kit.numberFill)));
	}
	if (p.number !== undefined) {
		const [, top] = kitPoint(frame, g, 1, 0, g.numberTop);
		drawNumber(
			ctx,
			p.number,
			CX,
			top,
			g.numberHeight * KIT.scale,
			rgba(hexToRgb(kit.numberFill)),
			rgba(hexToRgb(kit.numberOutline)),
			KIT.numberOutline,
		);
	}
};
