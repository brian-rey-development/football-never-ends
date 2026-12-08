export const clamp = (v: number, a: number, b: number): number =>
	v < a ? a : v > b ? b : v;

export const lerp = (a: number, b: number, t: number): number =>
	a + (b - a) * t;

export const wrap = (a: number): number => {
	while (a > Math.PI) {
		a -= 2 * Math.PI;
	}
	while (a < -Math.PI) {
		a += 2 * Math.PI;
	}
	return a;
};
