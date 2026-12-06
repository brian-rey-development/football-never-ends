import { CX } from "./canvas.ts";
import type { Frame, KitGeometry, Point, Side } from "./types.ts";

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
