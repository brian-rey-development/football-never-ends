import g from "../../../util/g.ts";
import helpers from "../../../util/helpers.ts";
import {
	betterSeedHome,
	getNextRoundMatchups,
} from "../../season/playoffBracket.ts";
import type { PlayoffSeriesTeam } from "../../../../common/types/playoffs.ts";
import { getNumPlayInDaysLeft, simPlayIns } from "./playIn.ts";
import type { Bracket, Matchup, SimInfo } from "./types.ts";

type SeriesProbInputs = {
	awayWon: number;
	getProbHomeWins: (gameIndex: number) => number;
	homeWon: number;
	numGamesToWin: number;
};

// Each game's probability is used by several states of the series, so compute each one once
const memoizeByGame = (getProb: (gameIndex: number) => number) => {
	const probsByGame: number[] = [];
	return (gameIndex: number) => {
		const prob = probsByGame[gameIndex] ?? getProb(gameIndex);
		probsByGame[gameIndex] = prob;
		return prob;
	};
};

// Probability that home wins a series, given the current number of wins for each team. getProbHomeWins is the probability that home wins a game, by the number of games already played in the series.
const getSeriesProb = (inputs: SeriesProbInputs) => {
	const { awayWon, homeWon, numGamesToWin } = inputs;
	const getProb = memoizeByGame(inputs.getProbHomeWins);

	// probs[homeWins][awayWins]
	const probs: number[][] = Array.from({ length: numGamesToWin + 1 }, () => []);
	for (let i = numGamesToWin - 1; i >= homeWon; i--) {
		for (let j = numGamesToWin - 1; j >= awayWon; j--) {
			const prob = getProb(i + j);
			const ifWin = i + 1 === numGamesToWin ? 1 : probs[i + 1]![j]!;
			const ifLose = j + 1 === numGamesToWin ? 0 : probs[i]![j + 1]!;
			probs[i]![j] = prob * ifWin + (1 - prob) * ifLose;
		}
	}

	return probs[homeWon]![awayWon]!;
};

const isNeutral = (numMatchups: number) => {
	const neutralSite = g.get("neutralSite");
	return (
		neutralSite === "playoffs" ||
		(neutralSite === "finals" && numMatchups === 1)
	);
};

type StartingMatchups = { day: number; matchups: Matchup[]; round: number };

// The first round of the bracket that still needs to be played, after simulating any remaining play-in games, and the number of days from today until that round started or starts. This only reads bracket, so the same one can be used for every sim.
export const getStartingMatchups = (
	bracket: Bracket,
	info: SimInfo,
): StartingMatchups => {
	return {
		day: info.numDaysUntilPlayoffs + getNumPlayInDaysLeft(bracket),
		matchups:
			bracket.currentRound === -1
				? simPlayIns(bracket, info)
				: bracket.series[bracket.currentRound]!,
		round: Math.max(bracket.currentRound, 0),
	};
};

// After the conference rounds, seeds from different conferences are not comparable, so use the simulated records
const orderAcrossConfs = (
	teams: PlayoffSeriesTeam[],
	recordScores: Map<number, number>,
) => {
	const getRecordScore = (t: PlayoffSeriesTeam) => recordScores.get(t.tid) ?? 0;
	return teams.toSorted((a, b) => getRecordScore(b) - getRecordScore(a));
};

type RoundContext = {
	round: number;
	day: number;
	neutral: boolean;
	numGamesToWin: number;
	numGames: number;
};

const getRoundContext = (
	numMatchups: number,
	round: number,
	day: number,
	info: SimInfo,
): RoundContext => ({
	round,
	day,
	neutral: isNeutral(numMatchups),
	numGamesToWin: helpers.numGamesToWinRound(round, info.season),
	numGames: info.numGamesPlayoffSeries[round]!,
});

const makeHomeWinProb =
	(
		{ home, away }: { home: PlayoffSeriesTeam; away: PlayoffSeriesTeam },
		rc: RoundContext,
		info: SimInfo,
	) =>
	(gameIndex: number) => {
		const gameDay = rc.day + gameIndex - (home.won + away.won);
		return betterSeedHome(rc.numGames, gameIndex)
			? info.getGameProb(home.tid, away.tid, rc.neutral, gameDay)
			: 1 - info.getGameProb(away.tid, home.tid, rc.neutral, gameDay);
	};

const simSeries = (
	home: PlayoffSeriesTeam,
	away: PlayoffSeriesTeam,
	rc: RoundContext,
	info: SimInfo,
) => {
	const prob = getSeriesProb({
		awayWon: away.won,
		getProbHomeWins: makeHomeWinProb({ home, away }, rc, info),
		homeWon: home.won,
		numGamesToWin: rc.numGamesToWin,
	});
	return info.random() < prob ? home : away;
};

// Every series that is still going plays one game per day, and the next round starts once they are all done. This assumes the longest series goes the distance.
const simRound = (matchups: Matchup[], rc: RoundContext, info: SimInfo) => {
	let numDaysInRound = 0;

	const winners = matchups.map(({ home, away }) => {
		if (!away || home.won >= rc.numGamesToWin) {
			return home;
		}
		if (away.won >= rc.numGamesToWin) {
			return away;
		}

		const numGamesPlayed = home.won + away.won;
		const daysLeft = 2 * rc.numGamesToWin - 1 - numGamesPlayed;
		numDaysInRound = Math.max(numDaysInRound, daysLeft);
		return simSeries(home, away, rc, info);
	});

	return { winners, numDaysInRound };
};

const getNextMatchups = async (winners: PlayoffSeriesTeam[], info: SimInfo) => {
	const next = await getNextRoundMatchups({
		orderAcrossConfs: (teams) => orderAcrossConfs(teams, info.recordScores),
		playoffsByConf: info.byConf,
		reseed: g.get("playoffsReseed"),
		teamsWon: winners,
	});
	return next.map(({ home, away }) => ({
		home: { ...home, won: 0 },
		away: { ...away, won: 0 },
	}));
};

// Returns the tid of the champion. start.day is the number of days from today until the next game of start.matchups.
export const simBracket = async (start: StartingMatchups, info: SimInfo) => {
	let { round, matchups, day } = start;

	while (true) {
		const rc = getRoundContext(matchups.length, round, day, info);
		const { winners, numDaysInRound } = simRound(matchups, rc, info);
		day += numDaysInRound;

		if (winners.length <= 1) {
			return winners[0]?.tid;
		}

		matchups = await getNextMatchups(winners, info);
		round += 1;
	}
};
