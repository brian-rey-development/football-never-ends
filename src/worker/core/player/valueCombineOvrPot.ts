// Coefficients fitted from how potential and current ability predict future ability by age.
// Without potWeight, only current ovr counts
const AGE_WEIGHTS: {
	maxAge: number;
	potWeight?: number;
	currentWeight: number;
}[] = [
	{ maxAge: 19, potWeight: 0.7, currentWeight: 0.3 },
	{ maxAge: 20, potWeight: 0.65, currentWeight: 0.35 },
	{ maxAge: 22, potWeight: 0.6, currentWeight: 0.4 },
	{ maxAge: 23, potWeight: 0.55, currentWeight: 0.45 },
	{ maxAge: 24, potWeight: 0.45, currentWeight: 0.55 },
	{ maxAge: 25, potWeight: 0.3, currentWeight: 0.7 },
	{ maxAge: 26, potWeight: 0.15, currentWeight: 0.85 },
	{ maxAge: 27, potWeight: 0.025, currentWeight: 0.95 },
	{ maxAge: 28, currentWeight: 0.95 },
	{ maxAge: 29, currentWeight: 0.94 },
	{ maxAge: 30, currentWeight: 0.93 },
	{ maxAge: 33, currentWeight: 0.92 },
	{ maxAge: 38, currentWeight: 0.91 },
];

const OLDEST_CURRENT_WEIGHT = 0.9;

const valueCombineOvrPot = (
	current: number,
	potential: number,
	age: number,
) => {
	const row = AGE_WEIGHTS.find((weights) => age <= weights.maxAge);
	if (!row) {
		return OLDEST_CURRENT_WEIGHT * current;
	}

	if (row.potWeight === undefined) {
		return row.currentWeight * current;
	}

	return row.potWeight * potential + row.currentWeight * current;
};

export default valueCombineOvrPot;
