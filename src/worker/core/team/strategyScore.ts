import { meanOr } from "@fne/kernel";
// The record terms of the strategy score were tuned for an 82 game season, where a team 12 wins from the middle reaches the threshold of 20 almost alone. Football plays 17, so its record is read in 82 game units.
const REFERENCE_NUM_GAMES = 82;

// A front office that changes direction holds it for this many seasons, whatever the next records say
export const MIN_STRATEGY_DWELL = 3;

const TREND_WEIGHT = 0.8;
const AGE_WEIGHT = 5;
// One young star on a cheap deal opens a window, a second adds less, and more than two add nothing
const FOOTBALL_STAR_POINTS = 6;
const FOOTBALL_MAX_STARS = 2;

// A team with a tenth of the cap more room than the league next season gains 4 points
const CAP_OUTLOOK_WEIGHT = 40;

export type StrategyInputs = {
	won: number;
	dWon: number;
	age: number;
	youngStars: number;
	// Share of the cap that is free next season, from the contracts already signed
	capRoomShare: number;
};

export type LeagueReference = {
	age: number;
	capRoomShare: number;
};

// Age and cap room count against the league, so the score has no drift when the whole league ages or spends
export const footballStrategyScore = (
	{ won, dWon, age, youngStars, capRoomShare }: StrategyInputs,
	numGames: number,
	league: LeagueReference,
) =>
	(REFERENCE_NUM_GAMES / numGames) *
		(TREND_WEIGHT * dWon + (won - numGames / 2)) +
	AGE_WEIGHT * (league.age - age) +
	Math.min(youngStars, FOOTBALL_MAX_STARS) * FOOTBALL_STAR_POINTS +
	CAP_OUTLOOK_WEIGHT * (capRoomShare - league.capRoomShare);

export const leagueReferenceOf = (
	rows: readonly StrategyInputs[],
): LeagueReference => ({
	age: meanOr(
		rows.map((row) => row.age),
		0,
	),
	capRoomShare: meanOr(
		rows.map((row) => row.capRoomShare),
		0,
	),
});

// since is the season after which the strategy last changed, and is missing for a team that never changed it
export const dwellIsOver = (season: number, since: number | undefined) =>
	since === undefined || season - since >= MIN_STRATEGY_DWELL;
