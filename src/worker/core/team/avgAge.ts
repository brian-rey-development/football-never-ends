type AgedPlayer = {
	age: number;

	// undefined can happen with showRookies and no showNoStats in player.formatAll, treated the same as no minutes played
	stats: { min: number | undefined; gp: number | undefined } | undefined;
};

const rawAverageAge = (players: AgedPlayer[]) => {
	let sum = 0;
	for (const p of players) {
		sum += p.age;
	}
	return sum / players.length;
};

// Weighted by minutes played, or a raw average if nobody has any. min and gp can be missing in historical data, treated the same as no minutes played
const avgAge = (players: AgedPlayer[]) => {
	if (players.length === 0) {
		return;
	}

	let numerator = 0;
	let denominator = 0;
	for (const p of players) {
		if (p.stats) {
			const weight = p.stats.min ?? 0;
			numerator += p.age * weight;
			denominator += weight;
		}
	}

	if (numerator === 0 && denominator === 0) {
		return rawAverageAge(players);
	}
	return numerator / denominator;
};

export default avgAge;
