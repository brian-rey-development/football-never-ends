import { shuffle } from "../../../common/random.ts";
import { orderBy } from "../../../common/utils.ts";

type Matchup = [number, number];

// First look at games from teams with the most games left, otherwise they might be left until the end and take up entire days with one team
const orderByMostGamesLeft = (remainingMatchups: Set<Matchup>) => {
	const numGamesLeftByTid: Record<number, number> = {};
	for (const matchup of remainingMatchups) {
		for (const tid of matchup) {
			numGamesLeftByTid[tid] ??= 0;
			numGamesLeftByTid[tid] += 1;
		}
	}
	return orderBy(
		Array.from(remainingMatchups),
		(matchup) => {
			return Math.min(...matchup.map((tid) => numGamesLeftByTid[tid] ?? 0));
		},
		"desc",
	);
};

// Fill one day from the games that are left, until no team is free to play
const packOneDay = (remainingMatchups: Set<Matchup>, numTeams: number) => {
	const tidsUsed = new Set<number>();
	const matchupsToday: Matchup[] = [];

	for (const matchup of orderByMostGamesLeft(remainingMatchups)) {
		if (tidsUsed.has(matchup[0]) || tidsUsed.has(matchup[1])) {
			continue;
		}

		matchupsToday.push(matchup);
		remainingMatchups.delete(matchup);
		matchup.forEach((tid) => tidsUsed.add(tid));

		if (tidsUsed.size === numTeams) {
			break;
		}
	}

	return matchupsToday;
};

const packDailyMatchups = (matchups: Matchup[], allTids: Set<number>) => {
	const dailyMatchups: Matchup[][] = [];
	const remainingMatchups = new Set(matchups);

	while (remainingMatchups.size > 0) {
		dailyMatchups.push(packOneDay(remainingMatchups, allTids.size));
	}

	return dailyMatchups;
};

const moveMatchupsToTomorrow = (today: Matchup[], tomorrow: Matchup[]) => {
	const tidsTomorrow = new Set(tomorrow.flat());

	const toRemove = [];
	for (const [k, matchup] of today.entries()) {
		if (!tidsTomorrow.has(matchup[0]) && !tidsTomorrow.has(matchup[1])) {
			tomorrow.push(matchup);
			toRemove.push(k);
		}
	}

	// Remove from end, so indexes don't change
	toRemove.reverse();
	for (const index of toRemove) {
		today.splice(index, 1);
	}
};

// Start on 2nd to last day, see what we can move to the last day. Keep repeating, going further back each time. This is to make the end of season schedule less "jagged" (fewer teams that end the season early)
export const pushMatchupsTowardsEnd = (dailyMatchups: Matchup[][]) => {
	for (
		let startIndex = dailyMatchups.length - 2;
		startIndex >= 0;
		startIndex--
	) {
		for (let i = startIndex; i < dailyMatchups.length - 1; i++) {
			moveMatchupsToTomorrow(dailyMatchups[i]!, dailyMatchups[i + 1]!);
		}
	}
};

const groupScheduleCompact = (tids: Matchup[]) => {
	const matchups = [...tids];
	shuffle(matchups);

	const allTids = new Set(tids.flat());
	const dailyMatchups = packDailyMatchups(matchups, allTids);

	pushMatchupsTowardsEnd(dailyMatchups);

	// Some jaggedness remains, so just randomize it
	shuffle(dailyMatchups);

	return dailyMatchups.flat();
};

export default groupScheduleCompact;
