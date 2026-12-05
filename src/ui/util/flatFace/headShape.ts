import { CX, R } from "./canvas.ts";
import type { Person, Poly, Side } from "./types.ts";

export const jawMid = (p: Person) => (p.jaw + p.chinW) / 2 + p.fat * 3;

export const headHalf = (p: Person): Poly => {
	const { hw, yT, yC, jaw, jawY, chinW, fat, temple } = p;
	const cheek = hw * (0.93 + fat * 0.04);
	return [
		R(0, yT),
		R(hw * 0.42, yT + 5),
		R(hw * 0.74, yT + 24),
		R(hw * 0.92, yT + 58),
		R(temple, 205),
		R(hw, 256),
		R(hw * 0.985, 290),
		R(cheek, 318),
		R((cheek + jaw) / 2 + fat * 2, (318 + jawY) / 2),
		R(jaw, jawY),
		R(jawMid(p), (jawY + yC) / 2 + 3),
		R(chinW, yC - 9),
		R(chinW * 0.55, yC - 1.5),
		R(0, yC),
	];
};

export const sideAt = (half: Poly, y: number) => {
	let [x0, y0] = half[0];
	for (const [x1, y1] of half.slice(1)) {
		if (y <= y1) {
			return x0 - CX + ((x1 - x0) * (y - y0)) / (y1 - y0 || 1);
		}
		[x0, y0] = [x1, y1];
	}
	return 0;
};

// How much a side of the face takes part in the smile. A smirk pulls one side up and leaves the other slack.
export const smileOn = (p: Person, s: Side) =>
	p.smile * (p.smirk === 0 ? 1 : p.smirk === s ? 1.35 : 0.55);
