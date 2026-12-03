import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import logEvent from "../../util/logEvent.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { PlayoffSeries } from "../../../common/types/playoffs.ts";
import type { GameResults } from "./types.ts";
import { findSeries } from "./writeGameStats.ts";
import {
	getPlayInTargetTid,
	placePlayInWinner,
} from "../season/playoffBracket.ts";
import getWinner from "../../../common/getWinner.ts";
import formatScoreWithShootout from "../../../common/formatScoreWithShootout.ts";
import { getPlayoffsByConf } from "../season/getPlayoffsByConf.ts";

type Series = NonNullable<ReturnType<typeof findSeries>>;

// Here, "home" is the team with homecourt advantage in the series, and "away" is the other team, so a series needs both to be set
type ResolvedSeries = Series & { away: NonNullable<Series["away"]> };

type SeriesSide = ResolvedSeries["home"];

const addWin = (side: SeriesSide) => {
	side.won += 1;
};

// "first" is the side of the team listed first in the result
const addGameToSides = (
	first: SeriesSide,
	second: SeriesSide,
	result: GameResults,
	shootout: boolean,
) => {
	first.pts! += result.team[0].stat.pts;
	second.pts! += result.team[1].stat.pts;
	if (shootout) {
		first.sPts! += result.team[0].stat.sPts!;
		second.sPts! += result.team[1].stat.sPts!;
	}
};

const initSeriesTotals = (
	home: SeriesSide,
	away: SeriesSide,
	shootout: boolean,
) => {
	home.pts ??= 0;
	away.pts ??= 0;
	if (shootout) {
		home.sPts ??= 0;
		away.sPts ??= 0;
	}
};

const addPointsAndWin = (
	series: ResolvedSeries,
	result: GameResults,
	winner: number | undefined,
	shootout: boolean,
) => {
	const { away, home } = series;

	if (home.tid === result.team[0].id) {
		addGameToSides(home, away, result, shootout);
		addWin(winner === 0 ? home : away);
	} else if (away.tid === result.team[0].id) {
		addGameToSides(away, home, result, shootout);
		addWin(winner === 0 ? away : home);
	}
};

// Adds one game's points, shootout points and win to the series. Here, "home" for the game is result.team[0], which is not always series.home.
const addGameToSeries = (
	series: ResolvedSeries,
	result: GameResults,
	winner: number | undefined,
) => {
	const shootout = result.team[0].stat.sPts !== undefined;
	initSeriesTotals(series.home, series.away, shootout);
	addPointsAndWin(series, result, winner, shootout);

	series.gids ??= [];
	series.gids.push(result.gid);
};

const sideOutcome = (winner: SeriesSide, loser: SeriesSide) => ({
	winnerPts: winner.pts,
	winnerTid: winner.tid,
	loserPts: loser.pts,
	loserTid: loser.tid,
	loserWon: loser.won,
});

export const getSeriesOutcome = (
	series: ResolvedSeries,
	numGamesToWinSeries: number,
) => {
	const [winner, loser] =
		series.away.won >= numGamesToWinSeries
			? [series.away, series.home]
			: [series.home, series.away];

	return {
		...sideOutcome(winner, loser),
		winnerSPts: winner.sPts,
		loserSPts: loser.sPts,
	};
};

type SeriesOutcome = ReturnType<typeof getSeriesOutcome>;

const teamLink = (tid: number) =>
	`<a href="${helpers.leagueUrl([
		"roster",
		`${g.get("teamInfoCache")[tid]?.abbrev}_${tid}`,
		g.get("season"),
	])}">${g.get("teamInfoCache")[tid]?.name}</a>`;

const seriesScoreText = (
	outcome: SeriesOutcome,
	numGamesToWinSeries: number,
) => {
	const { winnerPts, winnerSPts, loserPts, loserSPts, loserWon } = outcome;
	if (
		winnerPts === undefined ||
		loserPts === undefined ||
		numGamesToWinSeries !== 1
	) {
		return `${numGamesToWinSeries}-${loserWon}`;
	}
	return formatScoreWithShootout(
		{ pts: winnerPts, sPts: winnerSPts },
		{ pts: loserPts, sPts: loserSPts },
	);
};

const getRoundInfo = async (playoffSeries: PlayoffSeries) => {
	const playoffsByConf = await getPlayoffsByConf(g.get("season"));
	const numPlayoffRounds = g.get("numGamesPlayoffSeries", "current").length;
	const currentRoundText = helpers.playoffRoundName(
		playoffSeries.currentRound,
		numPlayoffRounds,
		playoffsByConf,
	);

	// Not needed, because individual game event in writeGameStats will cover this round
	const saveToDb =
		playoffSeries.currentRound >= 0 &&
		playoffSeries.currentRound >= numPlayoffRounds - 2;

	return { currentRoundText, saveToDb };
};

const shouldNotifySeriesResult = (
	series: ResolvedSeries,
	playoffSeries: PlayoffSeries,
) =>
	series.away.tid === g.get("userTid") ||
	series.home.tid === g.get("userTid") ||
	playoffSeries.currentRound ===
		g.get("numGamesPlayoffSeries", "current").length - 1;

const seriesResultText = (
	outcome: SeriesOutcome,
	roundText: string,
	numGamesToWinSeries: number,
) => {
	const winner = teamLink(outcome.winnerTid);
	const loser = teamLink(outcome.loserTid);
	const score = seriesScoreText(outcome, numGamesToWinSeries);
	return `The ${winner} defeated the ${loser} in the ${roundText}, ${score}.`;
};

// Log result of playoff series
const logSeriesResult = async (
	series: ResolvedSeries,
	playoffSeries: PlayoffSeries,
	numGamesToWinSeries: number,
	outcome: SeriesOutcome,
	conditions: Conditions,
) => {
	const { currentRoundText, saveToDb } = await getRoundInfo(playoffSeries);
	logEvent(
		{
			type: "playoffs",
			text: seriesResultText(outcome, currentRoundText, numGamesToWinSeries),
			showNotification: shouldNotifySeriesResult(series, playoffSeries),
			tids: [outcome.winnerTid, outcome.loserTid],
			score: 10,
			saveToDb,
		},
		conditions,
	);
};

const findPlayInIndexes = (playoffSeries: PlayoffSeries, series: Series) => {
	let playInsIndex;
	let playInIndex;
	for (const [i, playIn] of playoffSeries.playIns!.entries()) {
		for (const [j, matchup] of playIn.entries()) {
			if (matchup === series) {
				playInsIndex = i;
				playInIndex = j;
				break;
			}
		}
	}

	if (playInIndex === undefined || playInsIndex === undefined) {
		throw new Error("Play-in matchup not found");
	}
	return { playInsIndex, playInIndex };
};

// If this is the first game (top 2 teams) or last game (2nd round) of a play-in tournament, this is where the winner moves to in the playoffs
const findPlayInTargetTid = (
	series: ResolvedSeries,
	playoffSeries: PlayoffSeries,
) => {
	const { playInsIndex, playInIndex } = findPlayInIndexes(
		playoffSeries,
		series,
	);
	return getPlayInTargetTid(playoffSeries.playIns![playInsIndex]!, playInIndex);
};

// Update playoffRoundsWon, since now team has actually made the playoffs
const markMadePlayoffs = async (winnerTid: number) => {
	const teamSeason = await idb.cache.teamSeasons.indexGet(
		"teamSeasonsBySeasonTid",
		[g.get("season"), winnerTid],
	);
	if (teamSeason) {
		teamSeason.playoffRoundsWon = 0;
		await idb.cache.teamSeasons.put(teamSeason);
	}
};

const advancePlayInWinner = async (
	series: ResolvedSeries,
	playoffSeries: PlayoffSeries,
	winnerTid: number,
) => {
	const targetTid = findPlayInTargetTid(series, playoffSeries);
	if (targetTid === undefined) {
		return;
	}

	const winner = series.away.tid === winnerTid ? series.away : series.home;
	placePlayInWinner(playoffSeries.series[0]!, targetTid, winner);

	await markMadePlayoffs(winnerTid);
};

const findResolvedSeries = (
	playoffSeries: PlayoffSeries,
	result: GameResults,
) => {
	const series = findSeries(
		playoffSeries,
		result.team[0].id,
		result.team[1].id,
	);
	if (!series || !series.away) {
		return undefined;
	}
	return series as ResolvedSeries;
};

const concludeSeries = async (
	series: ResolvedSeries,
	playoffSeries: PlayoffSeries,
	numGamesToWinSeries: number,
	conditions: Conditions,
) => {
	const outcome = getSeriesOutcome(series, numGamesToWinSeries);
	await logSeriesResult(
		series,
		playoffSeries,
		numGamesToWinSeries,
		outcome,
		conditions,
	);

	if (playoffSeries.currentRound === -1 && playoffSeries.playIns) {
		await advancePlayInWinner(series, playoffSeries, outcome.winnerTid);
	}
};

// Did the home (0) or away (1) team win this game? Here, "home" refers to this game, not the team which has homecourt advantage in the playoffs, which is what series.home refers to below.
const getGameWinner = (result: GameResults) =>
	getWinner([result.team[0].stat, result.team[1].stat]);

const isSeriesDecided = (series: ResolvedSeries, numGamesToWinSeries: number) =>
	series.away.won >= numGamesToWinSeries ||
	series.home.won >= numGamesToWinSeries;

const updateOneGame = async (
	result: GameResults,
	playoffSeries: PlayoffSeries,
	numGamesToWinSeries: number,
	conditions: Conditions,
) => {
	const series = findResolvedSeries(playoffSeries, result);
	if (!series) {
		return;
	}

	addGameToSeries(series, result, getGameWinner(result));

	if (!isSeriesDecided(series, numGamesToWinSeries)) {
		return;
	}

	await concludeSeries(series, playoffSeries, numGamesToWinSeries, conditions);
};

const updatePlayoffSeries = async (
	results: GameResults[],
	conditions: Conditions,
) => {
	const playoffSeries = await idb.cache.playoffSeries.get(g.get("season"));
	if (!playoffSeries) {
		throw new Error("playoffSeries not found");
	}

	const numGamesToWinSeries = helpers.numGamesToWinRound(
		playoffSeries.currentRound,
	);

	for (const result of results) {
		await updateOneGame(result, playoffSeries, numGamesToWinSeries, conditions);
	}

	await idb.cache.playoffSeries.put(playoffSeries);
};

export default updatePlayoffSeries;
