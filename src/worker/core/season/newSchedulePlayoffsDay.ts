import setSchedule from "./setSchedule.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import local from "../../util/local.ts";
import * as sim from "../../util/sim.ts";
import type {
	PlayInTournament,
	PlayoffSeries,
	PlayoffSeriesTeam,
} from "../../../common/types/playoffs.ts";
import type { TeamSeason } from "../../../common/types/team.ts";
import { groupByUnique } from "../../../common/utils.ts";
import {
	ORDER_TEAMS_SEASON_ATTRS,
	ORDER_TEAMS_STATS,
	orderTeams,
} from "../../util/orderTeams.ts";
import { ALL_STAR_GAME_TIDS } from "@fne/football";
import {
	betterSeedHome,
	getNextRoundMatchups,
	getPlayInFinalGame,
} from "./playoffBracket.ts";
import { getPlayoffsByConf } from "./getPlayoffsByConf.ts";
import { getFormattedAll } from "../team/getFormatted.ts";

const seriesIsNotOver = (
	home: PlayoffSeriesTeam,
	away: PlayoffSeriesTeam | undefined,
	numGamesToWin: number,
): away is PlayoffSeriesTeam =>
	!!(away && home.won < numGamesToWin && away.won < numGamesToWin);

const getTeamsForOrderTeams = () => {
	return getFormattedAll({
		attrs: ["tid"],
		seasonAttrs: ORDER_TEAMS_SEASON_ATTRS,
		stats: ORDER_TEAMS_STATS,
		season: g.get("season"),
		showNoStats: true,
	});
};

type Tids = [number, number][];
type PlayoffRound = PlayoffSeries["series"][number];

// If length is 3, that means the final game in the play-in was already scheduled, so no need to do any more
const needsSecondRound = (playIn: PlayInTournament) =>
	playIn.length === 2 &&
	playIn[0].home.won + playIn[0].away.won === 1 &&
	playIn[1].home.won + playIn[1].away.won === 1;

const getUnplayedTids = (playIn: PlayInTournament): Tids =>
	playIn
		.filter((matchup) => matchup.home.won === 0 && matchup.away.won === 0)
		.map((matchup) => [matchup.home.tid, matchup.away.tid]);

// Mutates playIns by adding the final game once the first 2 are done
const collectPlayInGames = (playIns: PlayInTournament[]) => {
	const tids: Tids = [];

	// Is play-in tournament still going on?
	for (const playIn of playIns) {
		if (needsSecondRound(playIn)) {
			const matchup = getPlayInFinalGame(playIn);
			playIn.push(matchup);
			tids.push([matchup.home.tid, matchup.away.tid]);
		} else {
			tids.push(...getUnplayedTids(playIn));
		}
	}

	return tids;
};

// Returns false if the play-in is over
const schedulePlayInGames = async (
	playoffSeries: PlayoffSeries,
	playIns: PlayInTournament[],
) => {
	const tids = collectPlayInGames(playIns);

	if (tids.length > 0) {
		await idb.cache.playoffSeries.put(playoffSeries);
		await setSchedule(tids);
		return true;
	}

	// playIn is over, so proceed to next round
	playoffSeries.currentRound = 0;
	return false;
};

const getMinGamesPlayed = (round: PlayoffRound, numGamesToWin: number) => {
	let minGamesPlayedThisRound = Infinity;
	for (const { away, home } of round) {
		if (seriesIsNotOver(home, away, numGamesToWin)) {
			const numGames = home.won + away.won;
			if (numGames < minGamesPlayedThisRound) {
				minGamesPlayedThisRound = numGames;
			}
		}
	}
	return minGamesPlayedThisRound;
};

// Try to schedule games if there are active series. Because live game sim is an individual game now, not a whole day, need to check if some series are ahead of others and therefore should not get a game today. Make sure to set home/away teams correctly! Home for the lower seed is 1st, 2nd, 5th, and 7th games.
const getRoundGames = (
	round: PlayoffRound,
	rnd: number,
	numGamesToWin: number,
) => {
	const minGames = getMinGamesPlayed(round, numGamesToWin);
	const seriesLength = g.get("numGamesPlayoffSeries", "current")[rnd]!;
	return round.flatMap(({ away, home }): Tids => {
		if (!seriesIsNotOver(home, away, numGamesToWin)) {
			return [];
		}
		const numGames = home.won + away.won;
		const homeFirst = betterSeedHome(seriesLength, numGames);
		const matchup: [number, number] = homeFirst
			? [home.tid, away.tid]
			: [away.tid, home.tid];
		return numGames > minGames ? [] : [matchup];
	});
};

// Check if we need a playoffs All-Star Game
const needsPlayoffsAllStarGame = async (round: PlayoffRound) => {
	if (
		g.get("allStarGame") === -1 &&
		round.length === 1 &&
		round[0]!.home.won === 0 &&
		round[0]!.away?.won === 0
	) {
		// Make sure we didn't just play the All-Star Game - only schedule once
		const allStar = await idb.merged.allStars.get(g.get("season"));
		return !allStar?.score;
	}
	return false;
};

const addSeriesWinHype = (teamSeason: TeamSeason) => {
	teamSeason.hype += 0.05;

	if (teamSeason.hype > 1) {
		teamSeason.hype = 1;
	}
};

const getTeamSeason = async (tid: number) => {
	const teamSeason = await idb.cache.teamSeasons.indexGet(
		"teamSeasonsBySeasonTid",
		[g.get("season"), tid],
	);
	if (!teamSeason) {
		throw new Error("No team season");
	}
	return teamSeason;
};

const getSeriesWinner = (
	{ home, away }: PlayoffRound[number],
	numGamesToWin: number,
) => (home.won >= numGamesToWin || !away ? home : away);

// Playoffs are over! Update the champion
const recordChampion = async (round: PlayoffRound, numGamesToWin: number) => {
	const champion = getSeriesWinner(round[0]!, numGamesToWin);
	const teamSeason = await getTeamSeason(champion.tid);
	teamSeason.playoffRoundsWon = g.get(
		"numGamesPlayoffSeries",
		"current",
	).length;
	addSeriesWinHype(teamSeason);

	await idb.cache.teamSeasons.put(teamSeason);
};

const getTeamsWon = (round: PlayoffRound, numGamesToWin: number) =>
	round.map((series) =>
		helpers.deepCopy(getSeriesWinner(series, numGamesToWin)),
	);

type OrderTeamsInput = Awaited<ReturnType<typeof getTeamsForOrderTeams>>;

const orderAcrossConfs = async (
	allTeams: OrderTeamsInput,
	teams: PlayoffSeriesTeam[],
) => {
	const tids = new Set(teams.map((t) => t.tid));
	const orderedTeams = await orderTeams(
		allTeams.filter((t) => tids.has(t.tid)),
		allTeams,
		{ skipDivisionLeaders: true },
	);

	// Should never happen, but just in case a team is missing, seeds are better than nothing
	if (orderedTeams.length !== teams.length) {
		return teams.toSorted((a, b) => a.seed - b.seed);
	}

	const teamsByTid = groupByUnique(teams, "tid");
	return orderedTeams.map((t) => teamsByTid[t.tid]!);
};

const makeOrderAcrossConfs = () => {
	let teamsForOrderTeams: OrderTeamsInput | undefined;
	return async (teams: PlayoffSeriesTeam[]) => {
		teamsForOrderTeams ??= await getTeamsForOrderTeams();
		return orderAcrossConfs(teamsForOrderTeams, teams);
	};
};

// Update hype for winning a series
const saveSeriesWinners = async (
	teamsWon: PlayoffSeriesTeam[],
	currentRound: number,
) => {
	const teamSeasonsToSave = [];
	for (const { tid } of teamsWon) {
		const teamSeason = await getTeamSeason(tid);
		teamSeason.playoffRoundsWon = currentRound;
		addSeriesWinHype(teamSeason);

		teamSeasonsToSave.push(teamSeason);
	}
	await idb.cache.teamSeasons.putAll(teamSeasonsToSave);
};

type NextMatchup = Awaited<ReturnType<typeof getNextRoundMatchups>>[number];

const resetMatchup = (matchup: NextMatchup) => {
	matchup.home.pts = undefined;
	matchup.away.pts = undefined;
	matchup.home.sPts = undefined;
	matchup.away.sPts = undefined;
	matchup.home.won = 0;
	matchup.away.won = 0;
};

// Can't just look in playoffSeries.byConf because of upgraded leagues and real players leagues started in the playoffs
const getNextMatchups = async (teamsWon: PlayoffSeriesTeam[]) =>
	getNextRoundMatchups({
		orderAcrossConfs: makeOrderAcrossConfs(),
		playoffsByConf: await getPlayoffsByConf(g.get("season")),
		reseed: g.get("playoffsReseed"),
		teamsWon,
	});

// Previously was just `playoffSeries.currentRound += 1` but some people reported that playoffSeries.currentRound was somehow getting too high, resulting in errors in other parts of the code. Not sure how that happened, but maybe this fixes it? I don't see anywhere else where playoffSeries.currentRound is updated.
// This works because any rounds that are not yet current will have no matchups in them
const countStartedRounds = (series: PlayoffSeries["series"]) =>
	series.filter((row) => row.length > 0).length - 1;

// Handle "Play until end of round"
const stopPlayingUntilEndOfRound = () => {
	if (local.playingUntilEndOfRound) {
		sim.requestStop();
		local.playingUntilEndOfRound = false;
	}
};

// Playoffs are not over! Make another round
const advanceToNextRound = async (
	playoffSeries: PlayoffSeries,
	rnd: number,
	numGamesToWin: number,
) => {
	const { series } = playoffSeries;

	stopPlayingUntilEndOfRound();

	const teamsWon = getTeamsWon(series[rnd]!, numGamesToWin);
	for (const [i, matchup] of (await getNextMatchups(teamsWon)).entries()) {
		resetMatchup(matchup);
		series[rnd + 1]![i] = matchup;
	}

	playoffSeries.currentRound = countStartedRounds(series);
	await idb.cache.playoffSeries.put(playoffSeries);

	await saveSeriesWinners(teamsWon, playoffSeries.currentRound);
};

const getPlayoffSeries = async () => {
	const playoffSeries = await idb.cache.playoffSeries.get(g.get("season"));
	if (!playoffSeries) {
		throw new Error("No playoff series");
	}
	return playoffSeries;
};

// Returns true if play-in games were scheduled
const trySchedulePlayIn = (playoffSeries: PlayoffSeries) => {
	const { playIns } = playoffSeries;
	if (playoffSeries.currentRound !== -1 || !playIns || playIns.length === 0) {
		return Promise.resolve(false);
	}
	return schedulePlayInGames(playoffSeries, playIns);
};

const scheduleRoundGames = async (round: PlayoffRound, tids: Tids) => {
	if (await needsPlayoffsAllStarGame(round)) {
		tids.unshift([...ALL_STAR_GAME_TIDS]);
	}

	await setSchedule(tids);
};

const finishRound = async (
	playoffSeries: PlayoffSeries,
	rnd: number,
	numGamesToWin: number,
): Promise<boolean> => {
	const round = playoffSeries.series[rnd]!;
	if (rnd === g.get("numGamesPlayoffSeries", "current").length - 1) {
		await recordChampion(round, numGamesToWin);
		return true;
	}

	await advanceToNextRound(playoffSeries, rnd, numGamesToWin);
	return newSchedulePlayoffsDay();
};

/**
 * Create a single day's schedule for an in-progress playoffs. If series are still in progress, the games are written and nothing else happens. If playoffs are over, the winner is updated and the caller goes to the next phase. Otherwise the next round is made, and the schedule for its first day is set next time.
 *
 * @memberOf core.season
 * @return {Promise.boolean} Resolves to true if the playoffs are over. Otherwise, false.
 */
const newSchedulePlayoffsDay = async (): Promise<boolean> => {
	const playoffSeries = await getPlayoffSeries();
	if (await trySchedulePlayIn(playoffSeries)) {
		return false;
	}

	const { series, currentRound: rnd } = playoffSeries;
	if (series.length === 0) {
		return true;
	}

	const numGamesToWin = helpers.numGamesToWinRound(rnd);
	const tids = getRoundGames(series[rnd]!, rnd, numGamesToWin);
	if (tids.length > 0) {
		await scheduleRoundGames(series[rnd]!, tids);
		return false;
	}

	return finishRound(playoffSeries, rnd, numGamesToWin);
};

export default newSchedulePlayoffsDay;
