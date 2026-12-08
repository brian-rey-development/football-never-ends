export const clamp = (v: number, a: number, b: number): number =>
	v < a ? a : v > b ? b : v;
export const hyp = Math.hypot;
export const lerp = (a: number, b: number, t: number): number =>
	a + (b - a) * t;
