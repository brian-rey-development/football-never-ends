import { CX, R } from "./canvas.js";

export const jawMid = (p) => (p.jaw + p.chinW) / 2 + p.fat * 3;

export const headHalf = (p) => {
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

export const sideAt = (half, y) => {
	for (let i = 1; i < half.length; i++) {
		const [x0, y0] = half[i - 1];
		const [x1, y1] = half[i];
		if (y <= y1) {
			return x0 - CX + ((x1 - x0) * (y - y0)) / (y1 - y0 || 1);
		}
	}
	return 0;
};

// How much a side of the face takes part in the smile. A smirk pulls one side up and leaves the other slack.
export const smileOn = (p, s) =>
	p.smile * (p.smirk === 0 ? 1 : p.smirk === s ? 1.35 : 0.55);
