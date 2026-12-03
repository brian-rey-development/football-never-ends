type Seed = [number, number | undefined]; // Return the seeds (0 indexed) for the matchups, in order (undefined is a bye)

const addMatchup = (
	currentRound: Seed[],
	team1: number | undefined,
	maxTeamInRound: number,
	byeSeeds: number[],
) => {
	if (typeof team1 !== "number") {
		throw Error("Invalid type");
	}

	const otherTeam = maxTeamInRound - team1;
	currentRound.push([
		team1,
		byeSeeds.includes(otherTeam) ? undefined : otherTeam,
	]);
};

// Add two matchups to the round for each team in lastRound. The sum of the seeds in a matchup is constant for an entire round!
const growRound = (lastRound: Seed[], byeSeeds: number[]): Seed[] => {
	const maxTeamInRound = lastRound.length * 4 - 1;
	const currentRound: Seed[] = [];
	const add = (team: number | undefined) =>
		addMatchup(currentRound, team, maxTeamInRound, byeSeeds);

	for (const [first, second] of lastRound) {
		// swapOrder stuff is just cosmetic, matchups would be the same without it, just displayed slightly differently
		const swapOrder =
			(currentRound.length / 2) % 2 === 1 && second !== undefined;
		add(swapOrder ? second : first);
		add(swapOrder ? first : second);
	}

	return currentRound;
};

const getNumRounds = (numPlayoffTeams: number, numPlayoffByes: number) => {
	const numRounds = Math.log2(numPlayoffTeams + numPlayoffByes);
	if (!Number.isInteger(numRounds)) {
		throw new Error(
			`Invalid genSeeds input: ${numPlayoffTeams} teams and ${numPlayoffByes} byes`,
		);
	}
	return numRounds;
};

const genPlayoffSeeds = (
	numPlayoffTeams: number,
	numPlayoffByes: number,
): Seed[] => {
	const numRounds = getNumRounds(numPlayoffTeams, numPlayoffByes);

	// Handle byes - replace lowest seeds with undefined
	const byeSeeds = Array.from(
		{ length: numPlayoffByes },
		(_, i) => numPlayoffTeams + i,
	);

	// Grow from the final matchup
	let lastRound: Seed[] = [[0, 1]];
	for (let i = 0; i < numRounds - 1; i++) {
		lastRound = growRound(lastRound, byeSeeds);
	}

	return lastRound;
};

export default genPlayoffSeeds;
