import { makeSeededRandom, clamp } from "@fne/kernel";
import { makeGetPregameWinProbability } from "@fne/football";
import g from "../../../util/g.ts";
import {
	genPlayoffSeriesFromTeams,
	InvalidPlayoffSettingsError,
} from "../../season/genPlayoffSeries.ts";
import { getPlayoffsByConf } from "../../season/getPlayoffsByConf.ts";
import {
	getHypotheticalTeam,
	type TeamSeasonRecord,
} from "../getHypotheticalTeam.ts";
import { groupRemainingGames } from "./seasonSim.ts";
import { getOvrOnDay } from "./teamStrength.ts";
import type { SimTeamOddsParams, SimTeamState, TeamOddsTeam } from "./types.ts";

// Fewer sims make the odds noisier, about 1.4 percentage points RMS error in playoff odds at 1000 and 2.8 at 250
const MAX_NUM_SIMS = 1000;
const MIN_NUM_SIMS = 250;

// Run time is proportional to the number of sims times this work, which is mostly simulating regular season games, plus some per team work like playoff seeding that costs about as much as 10 games. This budget is enough for MAX_NUM_SIMS in a 30 team league with a 162 game season, and big leagues get fewer sims so updating the odds after every day doesn't get too slow.
const WORK_BUDGET = 3_000_000;
const getNumSims = (numRemainingGames: number, numTeams: number) => {
	const workPerSim = numRemainingGames + 10 * numTeams;
	return clamp(
		Math.floor(WORK_BUDGET / Math.max(workPerSim, 1)),
		MIN_NUM_SIMS,
		MAX_NUM_SIMS,
	);
};

const getZeroRecordTeam = (teamSeason: TeamSeasonRecord, usePts: boolean) =>
	getHypotheticalTeam({ teamSeason, won: 0, lost: 0, usePts });

const isPlayoffSettingsValid = async (
	teams: TeamOddsTeam[],
	usePts: boolean,
	byConf: number | false,
	season: number,
) => {
	const simTeams = teams.map((t) => getZeroRecordTeam(t.teamSeason, usePts));
	try {
		const options = { byConf, season, skipTiebreakers: true };
		await genPlayoffSeriesFromTeams(simTeams, options);
		return true;
	} catch (error) {
		if (error instanceof InvalidPlayoffSettingsError) {
			return false;
		}
		throw error;
	}
};

const getInitialRecordScores = (teams: TeamOddsTeam[], usePts: boolean) => {
	const recordScores = new Map<number, number>();
	for (const { teamSeason } of teams) {
		const { pts, winp } = getZeroRecordTeam(teamSeason, usePts).seasonAttrs;
		recordScores.set(teamSeason.tid, usePts ? pts : winp);
	}
	return recordScores;
};

const makePlayoffsStrength = (
	teams: TeamOddsTeam[],
	simStates: Map<number, SimTeamState>,
) => {
	const avgOvr =
		teams.reduce((sum, t) => sum + t.playoffsOvrs.ovr, 0) /
		Math.max(teams.length, 1);
	const playoffsOvrs = new Map(
		teams.map((t) => [t.teamSeason.tid, t.playoffsOvrs]),
	);

	return (tid: number, day: number) => {
		const ovrs = playoffsOvrs.get(tid);
		return (
			(ovrs ? getOvrOnDay(ovrs, day) : avgOvr) +
			(simStates.get(tid)?.strengthOffset ?? 0)
		);
	};
};

const makeSimStates = (teams: TeamOddsTeam[]) =>
	new Map<number, SimTeamState>(
		teams.map((t) => [
			t.teamSeason.tid,
			{ lost: 0, strengthOffset: 0, won: 0 },
		]),
	);

const getSeasonSettings = async (season: number) => ({
	byConf: await getPlayoffsByConf(season),
	needDivisionRanks: g.get("playoffsNumTeamsDiv", season) > 0,
	numGamesPlayoffSeries: g.get("numGamesPlayoffSeries", season),
	usePts: g.get("pointsFormula", season) !== "",
});

const makeGameProbability = () =>
	makeGetPregameWinProbability({
		homeCourtAdvantage: g.get("homeCourtAdvantage"),
		numPeriods: g.get("numPeriods"),
		quarterLength: g.get("quarterLength"),
	});

type SeasonSettings = Awaited<ReturnType<typeof getSeasonSettings>>;

const getNumSimsFor = (params: SimTeamOddsParams) =>
	params.numSims ??
	getNumSims(params.remainingGames.length, params.teams.length);

const makeContext = (params: SimTeamOddsParams, settings: SeasonSettings) => {
	const { playoffSeries, remainingGames, season, teams } = params;
	const simStates = makeSimStates(teams);
	return {
		...settings,
		numDaysUntilPlayoffs: params.numDaysUntilPlayoffs,
		numSims: getNumSimsFor(params),
		playoffSeries,
		random: makeSeededRandom(1),
		recordScores: getInitialRecordScores(teams, settings.usePts),
		remainingMatchups: groupRemainingGames(remainingGames, simStates),
		season,
		simStates,
		teams,
		getProb: makeGameProbability(),
		getPlayoffsStrength: makePlayoffsStrength(teams, simStates),
	};
};

// Returns undefined if the playoff settings are not valid for these teams
export const prepareSimContext = async (params: SimTeamOddsParams) => {
	const { playoffSeries, season, teams } = params;
	const settings = await getSeasonSettings(season);
	const { byConf, usePts } = settings;
	const isValid =
		playoffSeries ||
		(await isPlayoffSettingsValid(teams, usePts, byConf, season));
	return isValid ? makeContext(params, settings) : undefined;
};
