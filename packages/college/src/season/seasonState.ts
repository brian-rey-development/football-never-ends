import type { PlayedGame } from "./standings.ts";
import type { GameResult } from "./statLines.ts";
import type { SeasonProgress, WeekResult } from "./seasonTypes.ts";
import { foldStats, recordOf } from "./weekRecord.ts";

// Every game played so far with its score, in the order it was played
export const playedGames = (weeks: WeekResult[]): PlayedGame[] =>
	weeks.flatMap((result) =>
		result.scheduled.map((game, index) => ({
			...game,
			score: result.games[index]!.score,
		})),
	);

const addRecord = ({ sim }: SeasonProgress, game: GameResult) => {
	const homeWon = game.score[0] > game.score[1];
	sim.records.get(homeWon ? game.home : game.away)!.won += 1;
	sim.records.get(homeWon ? game.away : game.home)!.lost += 1;
};

// A longest play is the longest of any game, as in the pro totals
const LONGEST_SUFFIX = "Lng";
const isLongest = (key: string) => key.endsWith(LONGEST_SUFFIX);

const addStat = (
	totals: Record<string, number>,
	key: string,
	value: number,
) => {
	const before = totals[key] ?? 0;
	totals[key] = isLongest(key) ? Math.max(before, value) : before + value;
};

const totalsOf = ({ sim }: SeasonProgress, pid: number) => {
	const known = sim.totals.get(pid);
	if (known) {
		return known;
	}
	const totals: Record<string, number> = {};
	sim.totals.set(pid, totals);
	return totals;
};

const addTotals = (state: SeasonProgress, game: GameResult) => {
	for (const line of game.lines) {
		const totals = totalsOf(state, line.pid);
		for (const key in line.stats) {
			addStat(totals, key, line.stats[key]!);
		}
	}
};

// A week read from a record is folded from the record, which never builds its lines
const addWeekTotals = (state: SeasonProgress, result: WeekResult) => {
	const record = recordOf(result);
	if (record) {
		foldStats(record, (pid) => totalsOf(state, pid), addStat);
		return;
	}
	result.games.forEach((game) => addTotals(state, game));
};

// Takes a played week into the state, whoever played it
export const foldWeek = (state: SeasonProgress, result: WeekResult) => {
	result.games.forEach((game) => addRecord(state, game));
	addWeekTotals(state, result);
	state.active = result.active;
	state.sim.injuries.push(...result.injuries);
	state.sim.weeks.push(result);
	state.nextWeek = result.week + 1;
};
