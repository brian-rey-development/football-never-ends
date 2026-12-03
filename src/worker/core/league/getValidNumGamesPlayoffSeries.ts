import { range } from "../../../common/utils.ts";

const isInvalidRoundCount = (numPlayoffRounds: number) =>
	typeof numPlayoffRounds !== "number" ||
	Number.isNaN(numPlayoffRounds) ||
	numPlayoffRounds <= 0;

const getValidNumPlayoffRounds = (
	numPlayoffRounds: number,
	numActiveTeams: number,
) => {
	if (isInvalidRoundCount(numPlayoffRounds)) {
		return 1;
	}

	for (let num = numPlayoffRounds; num > 0; num--) {
		if (2 ** num <= numActiveTeams) {
			return num;
		}
	}

	throw new Error("Cannot find numPlayoffTeams less than numActiveTeams");
};

const extendSeries = (numGamesPlayoffSeries: number[], length: number) => {
	const extended = [...numGamesPlayoffSeries];
	while (extended.length < length) {
		extended.push(extended.at(-1) ?? 7);
	}
	return extended;
};

// Ensure numGamesPlayoffSeries doesn't have an invalid value, relative to numActiveTeams. And if numPlayoffRounds is
// specified (old leagues), use that to set numGamesPlayoffSeries.
const getValidNumGamesPlayoffSeries = (
	numGamesPlayoffSeries: number[],
	initialNumPlayoffRounds: number | undefined,
	numActiveTeams: number,
) => {
	const requested = initialNumPlayoffRounds ?? numGamesPlayoffSeries.length;
	const numPlayoffRounds = getValidNumPlayoffRounds(requested, numActiveTeams);

	if (!Array.isArray(numGamesPlayoffSeries)) {
		// This should never happen!
		return range(numPlayoffRounds).map(() => 7);
	}

	if (numGamesPlayoffSeries.length > numPlayoffRounds) {
		return numGamesPlayoffSeries.slice(0, numPlayoffRounds);
	}

	return extendSeries(numGamesPlayoffSeries, numPlayoffRounds);
};

export default getValidNumGamesPlayoffSeries;
