export const clamp = (value: number, min: number, max: number): number =>
	Math.min(max, Math.max(min, value));

export const clamp01 = (value: number): number => clamp(value, 0, 1);

/** Rounds half up to `decimals` places and never returns -0. */
export const roundTo = (value: number, decimals = 0): number => {
	const scale = 10 ** decimals;
	return Math.round(value * scale) / scale + 0;
};

// The standard sigmoid, the inverse of the log-odds
export const logistic = (x: number): number => 1 / (1 + Math.exp(-x));
