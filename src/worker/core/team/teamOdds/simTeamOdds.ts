import {
	genSimulatedBracket,
	resetSimStates,
	simRegularSeason,
} from "./seasonSim.ts";
import { getStartingMatchups, simBracket } from "./bracketSim.ts";
import {
	getAliveTids,
	getChampion,
	getChampionOdds,
	getFirstRoundTids,
	getPlayoffsOdds,
	getPlayoffsOddsSets,
} from "./playoffOdds.ts";
import { prepareSimContext } from "./simContext.ts";
import type {
	PlayoffsOddsSets,
	SimContext,
	SimCounts,
	SimInfo,
	SimTeamOddsParams,
	TeamOdds,
	TeamOddsTeam,
} from "./types.ts";

const countOne = (counts: Map<number, number>, tid: number) =>
	counts.set(tid, (counts.get(tid) ?? 0) + 1);

const makeSimInfo = (context: SimContext): SimInfo => ({
	byConf: context.byConf,
	getGameProb: (home, away, neutral, day) =>
		context.getProb(
			context.getPlayoffsStrength(home, day),
			context.getPlayoffsStrength(away, day),
			neutral,
		),
	numDaysUntilPlayoffs: context.numDaysUntilPlayoffs,
	numGamesPlayoffSeries: context.numGamesPlayoffSeries,
	random: context.random,
	recordScores: context.recordScores,
	season: context.season,
});

const getSimBracket = async (context: SimContext, info: SimInfo) => {
	if (context.playoffSeries) {
		return context.playoffSeries;
	}
	simRegularSeason(context);
	const generated = await genSimulatedBracket(context);
	info.byConf = generated.byConf;
	return generated.bracket;
};

const runSim = async (
	context: SimContext,
	aliveTids: Set<number>,
	counts: SimCounts,
) => {
	resetSimStates(context.simStates, context.random);
	const info = makeSimInfo(context);
	const bracket = await getSimBracket(context, info);

	const start = getStartingMatchups(bracket, info);
	for (const tid of getFirstRoundTids(start.matchups)) {
		countOne(counts.playoffsCounts, tid);
	}

	const champ = await simBracket(start, info);
	if (champ !== undefined && aliveTids.has(champ)) {
		countOne(counts.titleCounts, champ);
		counts.numTitlesCounted += 1;
	}
};

const runSims = async (context: SimContext, aliveTids: Set<number>) => {
	const counts: SimCounts = {
		playoffsCounts: new Map<number, number>(),
		titleCounts: new Map<number, number>(),
		numTitlesCounted: 0,
	};
	for (let sim = 0; sim < context.numSims; sim++) {
		await runSim(context, aliveTids, counts);
	}
	return counts;
};

const getTitleOdds = (
	tid: number,
	aliveTids: Set<number>,
	counts: SimCounts,
) => {
	if (!aliveTids.has(tid)) {
		return { prob: 0, resolved: true };
	}
	const titles = counts.titleCounts.get(tid) ?? 0;
	return { prob: titles / Math.max(counts.numTitlesCounted, 1) };
};

const buildOdds = (
	teams: TeamOddsTeam[],
	oddsSets: PlayoffsOddsSets,
	aliveTids: Set<number>,
	counts: SimCounts,
	numSims: number,
) => {
	const odds: TeamOdds = {};
	for (const { teamSeason } of teams) {
		const { tid } = teamSeason;
		const count = counts.playoffsCounts.get(tid) ?? 0;
		odds[tid] = {
			playoffs: getPlayoffsOdds(oddsSets, tid, count, numSims),
			title: getTitleOdds(tid, aliveTids, counts),
		};
	}

	return odds;
};

/**
 * Simulates the rest of the season and the playoffs many times, or just the rest of the playoffs if playoffSeries is supplied.
 *
 * Unlike getFirstRoundSlotProbs, this needs to play out the bracket, and the size of the gaps between teams matter for that, so it does not share that code.
 *
 * Returns undefined if the playoff settings are not valid for these teams.
 */
export const simTeamOdds = async (params: SimTeamOddsParams) => {
	const { playoffSeries, season, teams } = params;
	const oddsSets = getPlayoffsOddsSets(playoffSeries, teams, season);
	const champion = playoffSeries && getChampion(playoffSeries, season);
	if (champion !== undefined) {
		return getChampionOdds(teams, oddsSets, champion);
	}

	const context = await prepareSimContext(params);
	if (!context) {
		return;
	}

	const aliveTids = playoffSeries
		? getAliveTids(playoffSeries, season)
		: oddsSets.playoffsAliveTids;
	const counts = await runSims(context, aliveTids);

	return buildOdds(teams, oddsSets, aliveTids, counts, context.numSims);
};
