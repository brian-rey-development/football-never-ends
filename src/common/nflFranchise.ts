import nflSeasons from "./nflSeasons.json";
import type { NflHistory } from "./nflTeams/types.ts";

// The real data runs through this season, so a league starting earlier replays years that must not count twice
const NFL_DATA_THROUGH = 2025;

const RESULT_ROUNDS = {
	missed: -1,
	wildcard: 0,
	divisional: 1,
	conference: 2,
	superBowl: 3,
	champion: 4,
} as const;

export const NFL_PLAYOFF_ROUNDS = RESULT_ROUNDS.champion;

type Result = keyof typeof RESULT_ROUNDS;

export type RealSeason = {
	season: number;
	won: number;
	lost: number;
	tied: number;
	playoffRoundsWon: number;
};

const isResult = (value: unknown): value is Result =>
	typeof value === "string" && value in RESULT_ROUNDS;

// Rows are [season, won, lost, tied, result], kept as arrays to keep the file small
const toRealSeason = ([season, won, lost, tied, result]: (
	| string
	| number
)[]): RealSeason => {
	if (!isResult(result)) {
		throw new Error(`Unknown NFL season result: ${String(result)}`);
	}
	return {
		season: Number(season),
		won: Number(won),
		lost: Number(lost),
		tied: Number(tied),
		playoffRoundsWon: RESULT_ROUNDS[result],
	};
};

const SEASONS: Record<string, (string | number)[][]> = nflSeasons;

export const realSeasonsOf = (abbrev: string): RealSeason[] =>
	(SEASONS[abbrev] ?? []).map(toRealSeason);

type SimulatedSeason = {
	season: number;
	won: number;
	lost: number;
	tied?: number;
	playoffRoundsWon: number;
	numPlayoffRounds: number;
};

const gamesOf = (s: { won: number; lost: number; tied?: number }) =>
	s.won + s.lost + (s.tied ?? 0);

const sumOf = (
	seasons: SimulatedSeason[],
	pick: (s: SimulatedSeason) => number,
) => seasons.reduce((total, s) => total + pick(s), 0);

const winPctOf = (r: NflHistory["record"]) =>
	gamesOf(r) === 0 ? 0 : (r.won + r.tied / 2) / gamesOf(r);

// The real trophy case keeps growing with what the franchise does in this league
export const withSimulatedSeasons = (
	real: NflHistory,
	seasons: SimulatedSeason[],
): NflHistory => {
	const played = seasons.filter(
		(s) => s.season > NFL_DATA_THROUGH && gamesOf(s) > 0,
	);
	const titles = played
		.filter((s) => s.playoffRoundsWon === s.numPlayoffRounds)
		.map((s) => s.season);
	const finals = played.filter(
		(s) =>
			s.numPlayoffRounds > 0 && s.playoffRoundsWon >= s.numPlayoffRounds - 1,
	);
	const playoffs = played.filter((s) => s.playoffRoundsWon >= 0);
	const record = {
		won: real.record.won + sumOf(played, (s) => s.won),
		lost: real.record.lost + sumOf(played, (s) => s.lost),
		tied: real.record.tied + sumOf(played, (s) => s.tied ?? 0),
	};
	return {
		...real,
		superBowls: [...real.superBowls, ...titles],
		conferenceTitles: real.conferenceTitles + finals.length,
		playoffAppearances: real.playoffAppearances + playoffs.length,
		lastPlayoffs: playoffs.at(-1)?.season ?? real.lastPlayoffs,
		record,
		winPct: played.length > 0 ? winPctOf(record) : real.winPct,
	};
};
