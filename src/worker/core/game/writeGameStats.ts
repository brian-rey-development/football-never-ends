import { ADVANCED_RAW_STAT_SET, isAllStarGame } from "@fne/football";
import { PHASE } from "../../../common/constants.ts";
import { updatePlayerAwards } from "../awards/awardsByPlayer.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import logEvent from "../../util/logEvent.ts";
import type { AllStars } from "../../../common/types/allStar.ts";
import type { BoxScorePlayer, Game } from "../../../common/types/game.ts";
import type { ByConf, PlayoffSeries } from "../../../common/types/playoffs.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { LocalStateUI } from "../../../common/types/ui.ts";
import type { LogEventType } from "../../../common/types/events.ts";
import type { GamePlayer, GameResults } from "./types.ts";
import getWinner from "../../../common/getWinner.ts";
import formatScoreWithShootout from "../../../common/formatScoreWithShootout.ts";
import { getBestPlayerBoxScore } from "../../../common/getBestPlayerBoxScore.ts";
import addGame from "../headToHead/addGame.ts";
import { getPlayoffsByConf } from "../season/getPlayoffsByConf.ts";
const findMvp = (game: Game): BoxScorePlayer | undefined => {
	let mvp: BoxScorePlayer | undefined;
	for (const t of game.teams) {
		if (game.won.tid === t.tid) {
			const output = getBestPlayerBoxScore(t.players);
			if (output) {
				mvp = output.p;
			}
		}
	}
	return mvp;
};

const mvpClutchText = (mvp: BoxScorePlayer, tid: number) =>
	`<a href="${helpers.leagueUrl(["player", mvp.pid])}">${
		mvp.name
	}</a> (<a href="${helpers.leagueUrl([
		"roster",
		`${g.get("teamInfoCache")[tid]?.abbrev}_${tid}`,
		g.get("season"),
	])}">${g.get("teamInfoCache")[tid]?.abbrev}</a>) won the All-Star MVP award.`;

const saveMvpAward = async (
	game: Game,
	mvp: BoxScorePlayer,
	tid: number,
	conditions: Conditions,
) => {
	const awardsByPlayer = [
		{
			pid: mvp.pid,
			tid,
			name: mvp.name,
			award: { type: "All-Star MVP" },
		},
	];

	await updatePlayerAwards({
		awardsToDelete: [],
		awardsToSave: awardsByPlayer,
		logEventInfo: {
			allStarGID: game.gid,
			conditions,
		},
		season: g.get("season"),
	});
};

const allStarMVP = async (
	game: Game,
	allStars: AllStars | undefined,
	conditions: Conditions,
) => {
	const mvp = findMvp(game);

	if (!mvp) {
		return;
	}

	const p = await idb.cache.players.get(mvp.pid); // Needed for real tid

	if (!p) {
		return;
	}

	if (allStars) {
		allStars.mvp = {
			pid: p.pid,
			tid: p.tid,
			name: `${p.firstName} ${p.lastName}`,
		}; // Will be saved later
	}

	// Save to clutchPlays (attached to ASG box score) and also store/notify normally
	if (!game.clutchPlays) {
		return;
	}

	game.clutchPlays.push(mvpClutchText(mvp, p.tid));

	await saveMvpAward(game, mvp, p.tid, conditions);
};

export const findSeries = (
	playoffSeries: PlayoffSeries,
	tid0: number,
	tid1: number,
) => {
	const isValidSeries = (s: (typeof playoffSeries.series)[number][number]) => {
		// Here and below, can't assume series and game have same home/away, because for series "home" means home court advantage in series, but for game it means this individual game.
		if (s.home.tid === tid0 && s.away?.tid === tid1) {
			return true;
		}
		if (s.home.tid === tid1 && s.away?.tid === tid0) {
			return true;
		}

		return false;
	};

	if (playoffSeries.currentRound === -1 && playoffSeries.playIns) {
		// Play-in tournament
		for (const playIn of playoffSeries.playIns) {
			const series = playIn.find(isValidSeries);
			if (series) {
				return series;
			}
		}
	} else {
		// Regular playoffs
		const roundSeries = playoffSeries.series[playoffSeries.currentRound];
		return roundSeries?.find(isValidSeries);
	}
};

type SeriesTeam = { seed: number; won: number };

const buildPlayoffInfos = (
	first: SeriesTeam,
	second: SeriesTeam,
	winner: number,
) => {
	const firstWon = winner === 0 ? 1 : 0;
	const secondWon = winner === 1 ? 1 : 0;

	return [
		{
			seed: first.seed,
			won: first.won + firstWon,
			lost: second.won + secondWon,
		},
		{
			seed: second.seed,
			won: second.won + secondWon,
			lost: first.won + firstWon,
		},
	] as const;
};

const getPlayoffInfos = async (game: Game) => {
	if (g.get("phase") !== PHASE.PLAYOFFS) {
		return {};
	}

	const playoffSeries = await idb.cache.playoffSeries.get(g.get("season"));
	if (!playoffSeries) {
		return {};
	}

	const series = findSeries(
		playoffSeries,
		game.teams[0].tid,
		game.teams[1].tid,
	);

	if (!series || !series.away) {
		return {};
	}

	const first =
		series.home.tid === game.teams[0].tid ? series.home : series.away;
	const second =
		series.home.tid === game.teams[0].tid ? series.away : series.home;

	const playoffInfos = buildPlayoffInfos(first, second, getWinner(game.teams));

	const numGamesToWinSeries = helpers.numGamesToWinRound(
		playoffSeries.currentRound,
	);

	return {
		currentRound: playoffSeries.currentRound,
		numGamesToWinSeries,
		playoffInfos,
	};
};

const SPARSE_STATS: ReadonlySet<string> = ADVANCED_RAW_STAT_SET;

// Most players record no advanced stats in a game, so their zeros are left out of the saved box score
const omitFromBoxScore = (key: string, value: unknown) =>
	value === 0 && SPARSE_STATS.has(key);

const initialBoxScoreTeam = (results: GameResults, t: 0 | 1) => ({
	tid: results.team[t].id,
	ovr: results.team[t].ovr,
	won: results.team[t].won,
	lost: results.team[t].lost,
	tied: results.team[t].tied,
	otl: results.team[t].otl,
	players: [],
	pts: 0, // Will be filled in as a team stat later
});

const initBoxScore = (results: GameResults, att: number): Game => {
	const gameStats: Game = {
		gid: results.gid,
		day: results.day,
		att,
		clutchPlays: [],
		season: g.get("season"),
		numPeriods: g.get("numPeriods"),
		overtimes: results.overtimes,
		won: {
			tid: 0,
			pts: 0,
		},
		lost: {
			tid: 0,
			pts: 0,
		},
		scoringSummary: results.scoringSummary,
		matchSummary: results.matchSummary,
		teams: [initialBoxScoreTeam(results, 0), initialBoxScoreTeam(results, 1)],
	};
	if (results.forceWin !== undefined) {
		gameStats.forceWin = results.forceWin;
	}
	if (results.neutralSite) {
		gameStats.neutralSite = true;
	}
	if (g.get("phase") === PHASE.PLAYOFFS) {
		gameStats.playoffs = true;
	}
	return gameStats;
};

const boxScorePlayer = (p0: GamePlayer): BoxScorePlayer => {
	const stats: Record<string, number> = {};
	for (const [key, value] of Object.entries(p0.stat)) {
		if (!omitFromBoxScore(key, value)) {
			stats[key] = value;
		}
	}

	const p: BoxScorePlayer = {
		...stats,
		name: p0.name,
		pos: p0.pos,
		pid: p0.id,
		skills: helpers.deepCopy(p0.skills),
		injury: {
			type: p0.injury.type,
			gamesRemaining: p0.injury.gamesRemaining,
		},
	};
	if (p0.injury.newThisGame) {
		p.injury.newThisGame = true;
	}
	if (p0.injury.playingThrough) {
		p.injury.playingThrough = true;
	}
	if (p0.injuryAtStart) {
		p.injuryAtStart = p0.injuryAtStart;
	}
	p.jerseyNumber = p0.jerseyNumber;
	return p;
};

const addTeamStatsAndPlayers = (gameStats: Game, results: GameResults) => {
	for (const t of [0, 1] as const) {
		for (const key of Object.keys(results.team[t].stat)) {
			if (!omitFromBoxScore(key, results.team[t].stat[key])) {
				gameStats.teams[t][key] = results.team[t].stat[key];
			}
		}

		if (results.team[t].playerFeat) {
			gameStats.teams[t].playerFeat = true;
		}

		for (const p0 of results.team[t].player) {
			// In basketball, players who didn't play are shown in box score. In other sports, they aren't. So only save box score stats for players who actually played
			if (p0.stat.gp === 0) {
				continue;
			}

			gameStats.teams[t].players.push(boxScorePlayer(p0));
		}
	}
};

// Store some extra junk to make box scores easy
const addWinnerAndRecords = (gameStats: Game, results: GameResults) => {
	const otl = gameStats.overtimes > 0 && g.get("otl", "current");
	const winner = getWinner([results.team[0].stat, results.team[1].stat]);
	const [tw, tl] = winner === 0 ? ([0, 1] as const) : ([1, 0] as const);
	gameStats.won.tid = results.team[tw].id;
	gameStats.lost.tid = results.team[tl].id;
	gameStats.won.pts = results.team[tw].stat.pts;
	gameStats.lost.pts = results.team[tl].stat.pts;
	gameStats.won.sPts = results.team[tw].stat.sPts;
	gameStats.lost.sPts = results.team[tl].stat.sPts;
	const tied = winner === -1;

	if (g.get("phase") < PHASE.PLAYOFFS) {
		if (
			tied &&
			gameStats.teams[0].tied !== undefined &&
			gameStats.teams[1].tied !== undefined
		) {
			gameStats.teams[0].tied += 1;
			gameStats.teams[1].tied += 1;
		} else {
			gameStats.teams[tw].won! += 1;
			if (otl) {
				gameStats.teams[tl].otl! += 1;
			} else {
				gameStats.teams[tl].lost! += 1;
			}
		}
	}

	return { tied, tl, tw };
};

export const gameSimToBoxScore = async (results: GameResults, att: number) => {
	const gameStats = initBoxScore(results, att);
	const playoffs = g.get("phase") === PHASE.PLAYOFFS;

	const allStarGame = isAllStarGame(results.team[0].id, results.team[1].id);
	let allStars;

	if (allStarGame) {
		allStars = await idb.cache.allStars.get(g.get("season"));
	}

	addTeamStatsAndPlayers(gameStats, results);
	const { tied, tl, tw } = addWinnerAndRecords(gameStats, results);

	const { currentRound, numGamesToWinSeries, playoffInfos } =
		await getPlayoffInfos(gameStats);
	if (playoffInfos) {
		gameStats.teams[0].playoffs = playoffInfos[0];
		gameStats.teams[1].playoffs = playoffInfos[1];
		gameStats.numGamesToWinSeries = numGamesToWinSeries;
	}

	return {
		allStarGame,
		allStars,
		currentRound,
		gameStats,
		numGamesToWinSeries,
		playoffInfos,
		playoffs,
		tied,
		tl,
		tw,
	};
};

type UserGameInfo = {
	results: GameResults;
	tied: boolean;
	tw: 0 | 1;
	tl: 0 | 1;
};

const teamLink = (tid: number) =>
	helpers.leagueUrl([
		"roster",
		`${g.get("teamInfoCache")[tid]?.abbrev}_${tid}`,
		g.get("season"),
	]);

const userGameText = ({ results, tied, tw, tl }: UserGameInfo) => {
	let text;

	if (tied) {
		const otherTid =
			results.team[0].id === g.get("userTid")
				? results.team[1].id
				: results.team[0].id;
		text = `<span style="color: yellow; font-weight: bold; padding-right: 8px">T</span> Your team tied the <a href="${teamLink(
			otherTid,
		)}">${g.get("teamInfoCache")[otherTid]?.name}`;
	} else if (results.team[tw].id === g.get("userTid")) {
		text = `<span style="color: green; font-weight: bold; padding-right: 3px">W</span> Your team defeated the <a href="${teamLink(
			results.team[tl].id,
		)}">${g.get("teamInfoCache")[results.team[tl].id]?.name}`;
	} else {
		text = `<span style="color: red; font-weight: bold; padding-right: 8px">L</span> Your team lost to the <a href="${teamLink(
			results.team[tw].id,
		)}">${g.get("teamInfoCache")[results.team[tw].id]?.name}`;
	}

	text += `</a> <a href="${helpers.leagueUrl([
		"game_log",
		`${g.get("teamInfoCache")[g.get("userTid")]?.abbrev}_${g.get("userTid")}`,
		g.get("season"),
		results.gid,
	])}">${formatScoreWithShootout(results.team[tw].stat, results.team[tl].stat)}</a>.`;
	return text;
};

const logUserGame = (info: UserGameInfo, conditions: Conditions) => {
	const { results, tied, tw } = info;
	let type: LogEventType =
		results.team[tw].id === g.get("userTid") ? "gameWon" : "gameLost";
	if (tied) {
		type = "gameTied";
	}

	logEvent(
		{
			type,
			text: userGameText(info),
			saveToDb: false,
			tids: [results.team[0].id, results.team[1].id],
		},
		conditions,
	);
};

const logAllStarGame = (
	{ results, tied, tw, tl }: UserGameInfo,
	allStars: AllStars,
	conditions: Conditions,
) => {
	const text = `${allStars.teamNames[tw]} ${tied ? "tied" : "defeated"} ${
		allStars.teamNames[tl]
	} <a href="${helpers.leagueUrl([
		"game_log",
		"special",
		g.get("season"),
		results.gid,
	])}">${formatScoreWithShootout(results.team[tw].stat, results.team[tl].stat)} in the All-Star Game</a>.`;
	const type = tied ? "gameTied" : "gameWon";
	logEvent(
		{
			type,
			text,
			saveToDb: false,
			tids: [g.get("userTid")],
		},
		conditions,
	);
};

type PlayoffInfos = NonNullable<
	Awaited<ReturnType<typeof getPlayoffInfos>>["playoffInfos"]
>;

// How the series stands after the winner's game, and how much the news item is worth
const seriesLeadText = (
	winnerInfo: PlayoffInfos[number],
	numGamesToWinSeries: number,
	score: number,
) => {
	if (numGamesToWinSeries <= 1) {
		return { leadText: "", score };
	}
	const { won, lost } = winnerInfo;
	if (won === lost) {
		return { leadText: `, evening the series at ${won}-${lost}`, score };
	}
	if (won === numGamesToWinSeries) {
		// For winning semifinals
		return { leadText: `, winning the series ${won}-${lost}`, score: 20 };
	}
	if (won === lost + 1) {
		return { leadText: `, taking a ${won}-${lost} series lead`, score };
	}
	if (won > lost) {
		return { leadText: `, extending their ${won}-${lost} series lead`, score };
	}
	return { leadText: `, closing their ${won}-${lost} series deficit`, score };
};

type PlayoffNewsInput = {
	results: GameResults;
	tw: 0 | 1;
	tl: 0 | 1;
	currentRound: number;
	numPlayoffRounds: number;
	numGamesToWinSeries: number;
	playoffInfos: PlayoffInfos;
	playoffsByConf: ByConf;
};

const playoffNewsText = (
	{
		results,
		tw,
		tl,
		currentRound,
		numPlayoffRounds,
		numGamesToWinSeries,
		playoffInfos,
		playoffsByConf,
	}: PlayoffNewsInput,
	leadText: string,
) => {
	const round = helpers.playoffRoundName(
		currentRound,
		numPlayoffRounds,
		playoffsByConf,
	);
	const gameNum = playoffInfos[0].won + playoffInfos[0].lost;
	const gameNumText = numGamesToWinSeries > 1 ? ` game ${gameNum} of` : "";

	return `The <a href="${teamLink(results.team[tw].id)}">${
		g.get("teamInfoCache")[results.team[tw].id]?.name
	}</a> defeated the <a href="${teamLink(results.team[tl].id)}">${
		g.get("teamInfoCache")[results.team[tl].id]?.name
	}</a> <a href="${helpers.leagueUrl([
		"game_log",
		`${g.get("teamInfoCache")[g.get("userTid")]?.abbrev}_${g.get("userTid")}`,
		g.get("season"),
		results.gid,
	])}">${formatScoreWithShootout(results.team[tw].stat, results.team[tl].stat)}</a> in${gameNumText} the ${round}${leadText}.`;
};

// Save finals and semifinals, for news feed
const logPlayoffNews = async (
	input: PlayoffNewsInput,
	gameStats: Game,
	conditions: Conditions,
) => {
	const { results, tw, tl, currentRound, numPlayoffRounds } = input;
	const finals = currentRound >= numPlayoffRounds - 1;
	if (finals) {
		gameStats.finals = true;
	}

	const { leadText, score } = seriesLeadText(
		input.playoffInfos[tw],
		input.numGamesToWinSeries,
		currentRound === numPlayoffRounds - 1 ? 20 : 10,
	);

	// Await needed so this happens before the updatePlayoffSeries event
	await logEvent(
		{
			type: "playoffs",
			text: playoffNewsText(input, leadText),
			tids: [results.team[tw].id, results.team[tl].id],
			showNotification: false,
			score,
		},
		conditions,
	);
};

const isUserOrAllStarGame = (results: GameResults, allStarGame: boolean) =>
	results.team[0].id === g.get("userTid") ||
	results.team[1].id === g.get("userTid") ||
	allStarGame;

const buildGameToUi = (
	results: GameResults,
	gameStats: Game,
): LocalStateUI["games"][number] => ({
	forceWin: results.forceWin,
	gid: results.gid,
	overtimes: results.overtimes,
	numPeriods: g.get("numPeriods"),
	teams: [
		{
			ovr: results.team[0].ovr,
			pts: results.team[0].stat.pts,
			sPts: results.team[0].stat.sPts,
			tid: results.team[0].id,
			playoffs: gameStats.teams[0].playoffs,
		},
		{
			ovr: results.team[1].ovr,
			pts: results.team[1].stat.pts,
			sPts: results.team[1].stat.sPts,
			tid: results.team[1].id,
			playoffs: gameStats.teams[1].playoffs,
		},
	],
});

export const shootoutScore = (
	results: GameResults,
): [number, number] | undefined => {
	const [sPts0, sPts1] = [results.team[0].stat.sPts, results.team[1].stat.sPts];
	return sPts0 === undefined ? undefined : [sPts0, sPts1!];
};

const finishAllStarGame = async (
	results: GameResults,
	gameStats: Game,
	allStars: AllStars | undefined,
	conditions: Conditions,
) => {
	await allStarMVP(gameStats, allStars, conditions);

	if (allStars) {
		allStars.gid = results.gid;
		allStars.score = [results.team[0].stat.pts, results.team[1].stat.pts];
		const sPts = shootoutScore(results);
		if (sPts) {
			allStars.sPts = sPts;
		}
		allStars.overtimes = results.overtimes;
		await idb.cache.allStars.put(allStars);
	}
};

const logGameResult = (
	info: UserGameInfo,
	allStars: AllStars | undefined,
	conditions: Conditions,
) => {
	const { results } = info;
	if (
		results.team[0].id === g.get("userTid") ||
		results.team[1].id === g.get("userTid")
	) {
		logUserGame(info, conditions);
	} else if (isAllStarGame(results.team[0].id, results.team[1].id)) {
		if (allStars) {
			logAllStarGame(info, allStars, conditions);
		}
	}
};

const addHeadToHead = async (
	gameStats: Game,
	playoffInfos: PlayoffInfos | undefined,
	numGamesToWinSeries: number | undefined,
	currentRound: number | undefined,
	tw: 0 | 1,
) => {
	let seriesWinner: number | undefined;
	if (playoffInfos && playoffInfos[tw].won === numGamesToWinSeries) {
		seriesWinner = gameStats.won.tid;
	}
	await addGame({
		tids: [gameStats.won.tid, gameStats.lost.tid],
		pts: [gameStats.won.pts, gameStats.lost.pts],
		sPts:
			gameStats.won.sPts === undefined
				? undefined
				: [gameStats.won.sPts, gameStats.lost.sPts!],
		overtime: gameStats.overtimes > 0,
		playoffRound: currentRound,
		seriesWinner,
	});
};

type SeriesState = {
	tw: 0 | 1;
	tl: 0 | 1;
	currentRound: number | undefined;
	numGamesToWinSeries: number | undefined;
	playoffInfos: PlayoffInfos | undefined;
};

const logPlayoffNewsIfDeepRound = async (
	results: GameResults,
	gameStats: Game,
	{ tw, tl, currentRound, numGamesToWinSeries, playoffInfos }: SeriesState,
	conditions: Conditions,
) => {
	const numPlayoffRounds = g.get("numGamesPlayoffSeries", "current").length;
	const playoffsByConf = await getPlayoffsByConf(g.get("season"));
	if (
		numGamesToWinSeries === undefined ||
		currentRound === undefined ||
		currentRound < numPlayoffRounds - 2 ||
		currentRound < 0 ||
		!playoffInfos
	) {
		return;
	}

	await logPlayoffNews(
		{
			results,
			tw,
			tl,
			currentRound,
			numPlayoffRounds,
			numGamesToWinSeries,
			playoffInfos,
			playoffsByConf,
		},
		gameStats,
		conditions,
	);
};

const writeGameStats = async (
	results: GameResults,
	att: number,
	conditions: Conditions,
) => {
	const {
		allStarGame,
		allStars,
		currentRound,
		gameStats,
		numGamesToWinSeries,
		playoffInfos,
		tied,
		tl,
		tw,
	} = await gameSimToBoxScore(results, att);

	logGameResult({ results, tied, tw, tl }, allStars, conditions);

	await logPlayoffNewsIfDeepRound(
		results,
		gameStats,
		{ tw, tl, currentRound, numGamesToWinSeries, playoffInfos },
		conditions,
	);

	const gameToUi = isUserOrAllStarGame(results, allStarGame)
		? buildGameToUi(results, gameStats)
		: undefined;

	if (allStarGame) {
		await finishAllStarGame(results, gameStats, allStars, conditions);
	}

	await addHeadToHead(
		gameStats,
		playoffInfos,
		numGamesToWinSeries,
		currentRound,
		tw,
	);

	await idb.cache.games.put(gameStats);

	return gameToUi;
};

export default writeGameStats;
