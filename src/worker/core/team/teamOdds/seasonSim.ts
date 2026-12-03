import { realGauss } from "../../../../common/random.ts";
import { getDivisionRanks } from "../../../util/orderTeams.ts";
import { genPlayoffSeriesFromTeams } from "../../season/genPlayoffSeries.ts";
import {
	getHypotheticalTeam,
	type TeamSeasonRecord,
} from "../getHypotheticalTeam.ts";
import type {
	Bracket,
	GroupedMatchup,
	RemainingGame,
	SimContext,
	SimTeamState,
} from "./types.ts";

// How far a team's true strength can be from its ovr, in ovr points. Measured from how far season MOV is from what preseason ovr predicts, after taking out single game noise. One value is drawn per team per sim and used for all of its games, otherwise the best team wins too often, since it never has a bad season or a bad playoff run.
const STRENGTH_STD = 8;

const requireSimState = (simStates: Map<number, SimTeamState>, tid: number) => {
	const state = simStates.get(tid);
	if (!state) {
		throw new Error(`Remaining game for team ${tid}, which is not in teams`);
	}
	return state;
};

const toGroupedMatchup = (
	game: RemainingGame,
	simStates: Map<number, SimTeamState>,
): GroupedMatchup => ({
	away: requireSimState(simStates, game.away),
	awayOvr: game.awayOvr,
	home: requireSimState(simStates, game.home),
	homeOvr: game.homeOvr,
	numGames: 1,
});

// Teams play each other more than once, and a team's ovr only changes when an injured player gets healthier, so this avoids computing the same win probability again for every game
export const groupRemainingGames = (
	remainingGames: readonly RemainingGame[],
	simStates: Map<number, SimTeamState>,
) => {
	const matchups = new Map<string, GroupedMatchup>();
	for (const game of remainingGames) {
		const key = `${game.home},${game.away},${game.homeOvr},${game.awayOvr}`;
		const matchup = matchups.get(key);
		if (matchup) {
			matchup.numGames += 1;
		} else {
			matchups.set(key, toGroupedMatchup(game, simStates));
		}
	}
	return [...matchups.values()];
};

export const resetSimStates = (
	simStates: Map<number, SimTeamState>,
	random: () => number,
) => {
	for (const state of simStates.values()) {
		state.lost = 0;
		state.strengthOffset = realGauss(0, STRENGTH_STD, random);
		state.won = 0;
	}
};

const countHomeWins = (
	numGames: number,
	prob: number,
	random: () => number,
) => {
	let homeWins = 0;
	for (let i = 0; i < numGames; i++) {
		if (random() < prob) {
			homeWins += 1;
		}
	}
	return homeWins;
};

export const simRegularSeason = (context: SimContext) => {
	const { remainingMatchups, getProb, random } = context;
	for (const { away, awayOvr, home, homeOvr, numGames } of remainingMatchups) {
		const prob = getProb(
			homeOvr + home.strengthOffset,
			awayOvr + away.strengthOffset,
			false,
		);
		const homeWins = countHomeWins(numGames, prob, random);
		const awayWins = numGames - homeWins;
		home.won += homeWins;
		home.lost += awayWins;
		away.won += awayWins;
		away.lost += homeWins;
	}
};

const toSimTeam = (teamSeason: TeamSeasonRecord, context: SimContext) => {
	const { simStates, usePts, recordScores } = context;
	const state = simStates.get(teamSeason.tid);
	const simTeam = getHypotheticalTeam({
		teamSeason,
		won: state?.won ?? 0,
		lost: state?.lost ?? 0,
		usePts,
	});

	const { pts, winp } = simTeam.seasonAttrs;
	recordScores.set(teamSeason.tid, usePts ? pts : winp);
	return simTeam;
};

// Tiebreakers are skipped, which leaves tied teams in this order, so shuffle it
const getSimulatedTeams = (context: SimContext) =>
	context.teams
		.map(({ teamSeason }) => ({ teamSeason, tieOrder: context.random() }))
		.sort((a, b) => a.tieOrder - b.tieOrder)
		.map(({ teamSeason }) => toSimTeam(teamSeason, context));

export const genSimulatedBracket = async (context: SimContext) => {
	const { byConf, needDivisionRanks, season } = context;
	const simTeams = getSimulatedTeams(context);

	const divisionRanks = needDivisionRanks
		? await getDivisionRanks(simTeams, simTeams, {
				season,
				skipTiebreakers: true,
			})
		: undefined;
	const generated = await genPlayoffSeriesFromTeams(simTeams, {
		byConf,
		divisionRanks,
		season,
		skipTiebreakers: true,
	});
	const { playIns, series } = generated;
	const bracket: Bracket = { currentRound: playIns ? -1 : 0, playIns, series };
	return { bracket, byConf: generated.byConf };
};
