const getMaxSoftmaxValue = (players: { softmaxValue: number }[]) => {
	let maxValue = -Infinity;
	for (const p of players) {
		if (p.softmaxValue > maxValue) {
			maxValue = p.softmaxValue;
		}
	}
	return maxValue;
};

const getExponentialWeights = (
	players: { softmaxValue: number }[],
	param: number,
	maxValue: number,
) => {
	const weights: number[] = [];
	weights.length = players.length;

	let denominator = 0;
	for (let i = 0; i < players.length; i++) {
		// Preserve the division used by stableSoftmax for very large values
		const weight = Math.exp((param * players[i]!.softmaxValue) / maxValue);
		weights[i] = weight;
		denominator += weight;
	}
	return { weights, denominator };
};

const accumulateWeights = (
	weights: number[],
	denominator: number,
	equalWeights: boolean,
) => {
	let total = 0;
	for (let i = 0; i < weights.length; i++) {
		let weight = equalWeights ? 1 : weights[i]! / denominator;
		if (weight < 0 || Number.isNaN(weight)) {
			weight = Number.MIN_VALUE;
		}
		total += weight;
		weights[i] = total;
	}
	return weights;
};

export const getCumulativeWeights = (
	players: { softmaxValue: number }[],
	param: number,
) => {
	const maxValue = getMaxSoftmaxValue(players);
	const { weights, denominator } = getExponentialWeights(
		players,
		param,
		maxValue,
	);

	const equalWeights = maxValue === 0 || denominator === 0;
	return accumulateWeights(weights, denominator, equalWeights);
};
