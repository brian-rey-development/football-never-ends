import { shuffle } from "../../../common/random.ts";
import { orderBy } from "../../../common/utils.ts";
import helpers from "../../util/helpers.ts";
import { pushMatchupsTowardsEnd } from "./groupScheduleCompact.ts";

type Matchup = [number, number];
type MatchupKey = `${number}-${number}`;
type SeriesLength = 1 | 2 | 3 | 4;
type OngoingSeries = {
	matchup: readonly [number, number];
	numGamesLeft: number;
};

const matchupToKey = (matchup: Matchup) =>
	`${matchup[0]}-${matchup[1]}` as const;

// Group all games between same teams with same home/away
const groupGamesByMatchup = (tids: Matchup[]) => {
	const matchupsByKey: Record<MatchupKey, Matchup> = {};
	const matchupsGroupedByTeams: Record<MatchupKey, number> = {};
	for (const matchup of tids) {
		const key = matchupToKey(matchup);
		matchupsByKey[key] = matchup;
		matchupsGroupedByTeams[key] = (matchupsGroupedByTeams[key] ?? 0) + 1;
	}
	return { matchupsByKey, matchupsGroupedByTeams };
};

const FULL_SERIES_LENGTHS = new Set([3, 6, 9]);

const getTargetSeriesLength = (numGamesLeft: number): SeriesLength => {
	if (numGamesLeft === 1 || numGamesLeft === 2) {
		return numGamesLeft;
	}
	return FULL_SERIES_LENGTHS.has(numGamesLeft) ? 3 : 4;
};

// Take series of 3 or 4 as long as possible
const splitIntoSeries = (numGames: number) => {
	const lengths: SeriesLength[] = [];
	for (let left = numGames; left > 0;) {
		const targetLength = getTargetSeriesLength(left);
		left -= targetLength;
		lengths.push(targetLength);
	}
	return lengths;
};

// Divide into groups of 3 or 4
const divideIntoSeries = (
	matchupsGroupedByTeams: Record<MatchupKey, number>,
) => {
	const seriesGroupedByTeams: Record<MatchupKey, SeriesLength[]> = {};
	for (const key of helpers.keys(matchupsGroupedByTeams)) {
		seriesGroupedByTeams[key] = splitIntoSeries(matchupsGroupedByTeams[key]!);
	}
	for (const series of Object.values(seriesGroupedByTeams)) {
		// Randomize, or all the short series will be at the end
		shuffle(series);
	}
	return seriesGroupedByTeams;
};

type SeriesPool = {
	seriesGroupedByTeams: Record<MatchupKey, SeriesLength[]>;
	matchupsByKey: Record<MatchupKey, Matchup>;
};

const getBusyTids = (ongoingSeries: OngoingSeries[]) =>
	new Set(ongoingSeries.flatMap((series) => series.matchup));

const isBusy = (tids: Set<number>, matchup: Matchup) =>
	tids.has(matchup[0]) || tids.has(matchup[1]);

// Add new series from teams not yet in an ongoing series for tomorrow
const startNewSeries = (
	ongoingSeries: OngoingSeries[],
	seriesKeys: MatchupKey[],
	{ seriesGroupedByTeams, matchupsByKey }: SeriesPool,
) => {
	const tidsForTomorrow = getBusyTids(ongoingSeries);

	for (const key of seriesKeys) {
		const matchup = matchupsByKey[key]!;
		const numGames = isBusy(tidsForTomorrow, matchup)
			? undefined
			: seriesGroupedByTeams[key]!.pop();
		if (numGames !== undefined) {
			ongoingSeries.push({ matchup, numGamesLeft: numGames });
			tidsForTomorrow.add(matchup[0]);
			tidsForTomorrow.add(matchup[1]);
		}
	}
};

// Schedule games from ongoingSeries
const playOngoingSeries = (ongoingSeries: OngoingSeries[]) =>
	ongoingSeries.map((series): Matchup => {
		series.numGamesLeft -= 1;
		return [...series.matchup];
	});

// Shuffle each day so it doesn't keep picking the same team first, then order by number of series remaining, otherwise it tends to have some bunched series against the same team at the end of the season
const orderSeriesKeys = (
	seriesKeys: MatchupKey[],
	seriesGroupedByTeams: SeriesPool["seriesGroupedByTeams"],
) => {
	shuffle(seriesKeys);
	return orderBy(
		seriesKeys,
		(key) => seriesGroupedByTeams[key]!.length,
		"desc",
	);
};

const scheduleSeriesByDay = (numGamesTotal: number, pool: SeriesPool) => {
	let ongoingSeries: OngoingSeries[] = [];
	let seriesKeys = helpers.keys(pool.seriesGroupedByTeams);
	const dailyMatchups: Matchup[][] = [];
	let numGamesScheduled = 0;

	while (numGamesScheduled < numGamesTotal) {
		const tidsToday = playOngoingSeries(ongoingSeries);
		dailyMatchups.push(tidsToday);
		numGamesScheduled += tidsToday.length;

		ongoingSeries = ongoingSeries.filter((series) => series.numGamesLeft > 0);
		seriesKeys = orderSeriesKeys(seriesKeys, pool.seriesGroupedByTeams);
		startNewSeries(ongoingSeries, seriesKeys, pool);
	}

	return dailyMatchups;
};

const groupScheduleSeries = (tids: Matchup[]) => {
	const { matchupsByKey, matchupsGroupedByTeams } = groupGamesByMatchup(tids);
	const seriesGroupedByTeams = divideIntoSeries(matchupsGroupedByTeams);

	const dailyMatchups = scheduleSeriesByDay(tids.length, {
		seriesGroupedByTeams,
		matchupsByKey,
	});

	pushMatchupsTowardsEnd(dailyMatchups);

	// Some jaggedness remains, so just reverse it and put it at the beginning of the season. Not ideal, but it's less weird there.
	dailyMatchups.reverse();

	return dailyMatchups.flat();
};

export default groupScheduleSeries;
