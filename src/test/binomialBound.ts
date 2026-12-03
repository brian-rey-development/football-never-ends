const SQRT_2 = Math.sqrt(2);
const ERF_P = 0.3275911;
const ERF_COEFFICIENTS = [
	0.254829592, -0.284496736, 1.421413741, -1.453152027, 1.061405429,
];
const BOUND_SIGMAS = 4;

// Abramowitz and Stegun 7.1.26, good to about 1.5e-7
const erf = (x: number) => {
	const t = 1 / (1 + ERF_P * Math.abs(x));
	const poly = ERF_COEFFICIENTS.reduceRight((acc, c) => (acc + c) * t, 0);
	return Math.sign(x) * (1 - poly * Math.exp(-x * x));
};

// The chance that a normal error with this sd stays within the limit
export const probWithin = (limit: number, sd: number) =>
	sd === 0 ? 1 : erf(limit / (sd * SQRT_2));

// How many of a set of independent yes/no outcomes with these chances of being yes can be expected, give or take a few sigmas, so a test fails only when the count is out of reach of chance and not because of one unlucky seed
export const countRange = (chances: number[]) => {
	const expected = chances.reduce((a, b) => a + b, 0);
	const variance = chances.reduce((a, p) => a + p * (1 - p), 0);
	const slack = BOUND_SIGMAS * Math.sqrt(variance);
	return { low: expected - slack, high: expected + slack };
};
