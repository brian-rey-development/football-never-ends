import { PHASE } from "../../../common/constants.ts";
import loadTeams from "./loadTeams.ts";
import type { LoadedTeam } from "./types.ts";
import updatePlayoffSeries from "./updatePlayoffSeries.ts";
import writeGameStats from "./writeGameStats.ts";
import writePlayerStats from "./writePlayerStats.ts";
import writeTeamStats from "./writeTeamStats.ts";
import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import * as sim from "../../util/sim.ts";
import logEvent from "../../util/logEvent.ts";
import { toUI, toUIWithoutWaiting } from "../../util/toUI.ts";
import updatePlayMenu from "../../util/updatePlayMenu.ts";
import updateStatus from "../../util/updateStatus.ts";
import local from "../../util/local.ts";
import type { SimRun } from "../../util/sim.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { LocalStateUI } from "../../../common/types/ui.ts";
import type { Player } from "../../../common/types/player.ts";
import type { ScheduleGame } from "../../../common/types/game.ts";
import type { UpdateEvents } from "../../../common/types/updateEvents.ts";
import type { GameResults } from "./types.ts";
import { runHook } from "../executive/index.ts";
import college from "../college/index.ts";
import { setLiveSimRatingsStatsPopoverPlayers } from "./setLiveSimRatingsStatsPopoverPlayers.ts";
import {
	getOneUpcomingGame,
	recomputeLocalUITeamOvrs,
} from "../../util/recomputeLocalUITeamOvrs.ts";
import { last } from "@fne/kernel";
import { advStats } from "../../util/advStats.ts";
import { isTradeDeadline } from "@fne/football";

import { simForcedGame, simNormalGame, isForcedWin } from "./forcedGames.ts";
import nextGameIsAllStar from "../allStar/nextGameIsAllStar.ts";
import autoSign from "../freeAgents/autoSign.ts";
import decreaseDemands from "../freeAgents/decreaseDemands.ts";
import newPhase from "../phase/newPhase.ts";
import killOne from "../player/killOne.ts";
import { advanceDay } from "../scouting/deliver.ts";
import deleteScheduledTradeDeadline from "../season/deleteScheduledTradeDeadline.ts";
import getSchedule from "../season/getSchedule.ts";
import newSchedulePlayoffsDay from "../season/newSchedulePlayoffsDay.ts";
import checkRosterSizes from "../team/checkRosterSizes.ts";
import updateClinchedPlayoffs from "../team/updateClinchedPlayoffs.ts";
import betweenAiTeams from "../trade/betweenAiTeams.ts";

export { getGameResult } from "./getGameResult.ts";

type DayContext = {
	run: SimRun;
	numDays: number;
	conditions: Conditions;
	gidOneGame?: number;
	playByPlay?: boolean;
};

const getPhaseToStartIfOver = (
	schedule: ScheduleGame[],
	playoffsOver: boolean,
) => {
	if (g.get("phase") < PHASE.PLAYOFFS) {
		return schedule.length === 0 ? PHASE.PLAYOFFS : undefined;
	}
	return playoffsOver ? PHASE.DRAFT_LOTTERY : undefined;
};

// Switches to the playoffs or the draft lottery when the schedule or the playoffs ran out
const startNextPhaseIfOver = async (
	{ conditions, gidOneGame }: DayContext,
	schedule: ScheduleGame[],
	playoffsOver: boolean,
) => {
	const nextPhase = getPhaseToStartIfOver(schedule, playoffsOver);
	if (nextPhase === undefined) {
		return false;
	}

	await newPhase(nextPhase, conditions, gidOneGame !== undefined);
	return true;
};

const announceAllStarGame = async (
	{ conditions, gidOneGame }: DayContext,
	schedule: ScheduleGame[],
) => {
	const allStarNext = await nextGameIsAllStar(schedule);

	if (allStarNext && gidOneGame === undefined) {
		toUIWithoutWaiting(
			"realtimeUpdate",
			[[], helpers.leagueUrl(["all_star", "teams"])],
			conditions,
		);
	}
};

const flushCacheAndClearStatus = async (newPhaseCalled: boolean) => {
	if (!local.autoPlayUntil && !newPhaseCalled && idb.cache.dirty) {
		await updateStatus("Saving...");
		await idb.cache.flush();
	}
	await updateStatus();
};

// This is called when there are no more games to play, either due to the user's request (e.g. 1 week) elapsing or at the end of the regular season
const finishDays = async (ctx: DayContext, playoffsOver: boolean = false) => {
	await ctx.run.finish();

	// Check to see if the season is over
	const schedule = await getSchedule();
	const newPhaseCalled = await startNextPhaseIfOver(
		ctx,
		schedule,
		playoffsOver,
	);

	await flushCacheAndClearStatus(newPhaseCalled);

	if (schedule.length > 0 && !playoffsOver) {
		await announceAllStarGame(ctx, schedule);
	}

	await updatePlayMenu();
};

// Before writeGameStats, so LeagueTopBar can not update with game result
const prepareLiveSim = async (
	{ gidOneGame, playByPlay }: DayContext,
	results: GameResults[],
) => {
	if (gidOneGame !== undefined && playByPlay) {
		await toUI("updateLocal", [{ liveGameInProgress: true }]);

		// Run this before writing player stats
		await setLiveSimRatingsStatsPopoverPlayers(results);
	} else {
		// In case a live sim is still open in another tab
		local.liveSimRatingsStatsPopoverPlayers = undefined;
	}
};

const writeResultStats = async (
	results: GameResults[],
	conditions: Conditions,
) => {
	let gameToUi: LocalStateUI["games"][number] | undefined;

	for (const result of results) {
		const att = await writeTeamStats(result);

		const maybeGameToUi = await writeGameStats(result, att, conditions);
		if (maybeGameToUi) {
			gameToUi = maybeGameToUi;
		}
	}
	return gameToUi;
};

const updateSeriesOrClinching = async (
	results: GameResults[],
	conditions: Conditions,
) => {
	if (g.get("phase") === PHASE.PLAYOFFS) {
		// Update playoff series W/L
		await updatePlayoffSeries(results, conditions);
		return;
	}

	// Update clinchedPlayoffs, only if there are games left in the schedule. Otherwise, this would be inaccurate (not correctly accounting for tiebreakers) and redundant (going to be called again on phase change)
	const schedule = await getSchedule();
	if (schedule.length > 0) {
		await updateClinchedPlayoffs(false, conditions);
	}
};

const logInjuryTexts = (
	injuryTexts: string[],
	stopPlay: boolean,
	conditions: Conditions,
) => {
	if (injuryTexts.length === 0) {
		return;
	}
	logEvent(
		{
			type: "injuredList",
			text: injuryTexts.join("<br>"),
			showNotification: true,
			persistent: stopPlay,
			saveToDb: false,
		},
		conditions,
	);
};

const logHealedPlayer = (
	p: Player,
	score: number | undefined,
	healedText: string,
	conditions: Conditions,
) => {
	const pronoun = helpers.pronoun(g.get("gender"), "his");
	logEvent(
		{
			type: "healed",
			text: `${healedText} has recovered from ${pronoun} injury.`,
			showNotification: false,
			pids: [p.pid],
			tids: [p.tid],
			score,
		},
		conditions,
	);
};

const getHealedText = (p: Player) =>
	`${last(p.ratings).pos} <a href="${helpers.leagueUrl(["player", p.pid])}">${
		p.firstName
	} ${p.lastName}</a>`;

type InjuryDayContext = {
	pidsInjuredOneGameOrLess: Set<number>;
	healedTexts: string[];
	conditions: Conditions;
};

// Returns whether the player just healed. A user player who just healed gets its text pushed, unless the injury lasted one game or less
const healIfRecovered = (p: Player, ctx: InjuryDayContext) => {
	if (p.injury.type === "Healthy" || p.injury.gamesRemaining > 0) {
		return false;
	}

	const score = p.injury.score;
	p.injury = {
		type: "Healthy",
		gamesRemaining: 0,
	};
	const healedText = getHealedText(p);

	if (p.tid === g.get("userTid") && !ctx.pidsInjuredOneGameOrLess.has(p.pid)) {
		ctx.healedTexts.push(healedText);
	}

	logHealedPlayer(p, score, healedText, ctx.conditions);
	return true;
};

const countDownTradable = (p: Player) => {
	if (p.gamesUntilTradable === undefined) {
		p.gamesUntilTradable = 0; // Initialize for old leagues
		return true;
	}
	if (p.gamesUntilTradable > 0) {
		p.gamesUntilTradable -= 1;
		return true;
	}
	return false;
};

// Counts down one player's injury and tradable timers. Returns whether the player changed, and pushes the text for a user player who just healed
const advancePlayerDay = (p: Player, ctx: InjuryDayContext) => {
	const injured = p.injury.gamesRemaining > 0;
	if (injured) {
		p.injury.gamesRemaining -= 1;
	}

	const healed = healIfRecovered(p, ctx);
	const tradableChanged = countDownTradable(p);

	return injured || healed || tradableChanged;
};

const logHealedList = (healedTexts: string[], conditions: Conditions) => {
	if (healedTexts.length === 0) {
		return;
	}
	logEvent(
		{
			type: "healedList",
			text: healedTexts.join("<br>"),
			showNotification: true,
			saveToDb: false,
		},
		conditions,
	);
};

// Injury countdown - This must be after games are saved, of there is a race condition involving new injury assignment in writeStats. Free agents are handled in decreaseDemands.
const countDownInjuries = async (
	pidsInjuredOneGameOrLess: Set<number>,
	conditions: Conditions,
) => {
	const ctx: InjuryDayContext = {
		pidsInjuredOneGameOrLess,
		healedTexts: [],
		conditions,
	};
	const players = await idb.cache.players.indexGetAll("playersByTid", [
		0,
		Infinity,
	]);

	const playersToSave = players.filter((p) => advancePlayerDay(p, ctx));
	await idb.cache.players.putAll(playersToSave);

	logHealedList(ctx.healedTexts, conditions);
};

// Do this stuff after injuries, so autoSign knows the injury status of players for the next game
const updateFreeAgencyAndTrades = async () => {
	const currentPhase = g.get("phase");
	if (
		currentPhase === PHASE.REGULAR_SEASON ||
		currentPhase === PHASE.AFTER_TRADE_DEADLINE
	) {
		await decreaseDemands();
		await autoSign();
	}
	if (currentPhase === PHASE.REGULAR_SEASON) {
		await betweenAiTeams();
	}
};

// Tragic deaths only happen during the regular season!
const maybeKillPlayer = async (
	conditions: Conditions,
	updateEvents: UpdateEvents,
) => {
	if (
		g.get("phase") !== PHASE.PLAYOFFS &&
		Math.random() < g.get("tragicDeathRate") &&
		!g.get("repeatSeason") &&
		!g.get("forceHistoricalRosters")
	) {
		await killOne(conditions);

		if (g.get("stopOnInjury")) {
			sim.requestStop();
		}

		updateEvents.push("playerMovement");
	}
};

const processDayOver = async (
	pidsInjuredOneGameOrLess: Set<number>,
	conditions: Conditions,
	updateEvents: UpdateEvents,
) => {
	await countDownInjuries(pidsInjuredOneGameOrLess, conditions);
	await maybeKillPlayer(conditions, updateEvents);
	await updateFreeAgencyAndTrades();

	if (await advanceDay()) {
		updateEvents.push("scoutingReport");
	}

	await runHook("advanceDay");
};

// More stuff for LeagueTopBar - update ovrs based on injuries, and (if user just played a game) update the score of the user's last game and add their next game
// This is safe to do down here because injuries have been processed (if necessary) and games have been deleted from the schedule
const updateLeagueTopBar = async (
	gameToUi: LocalStateUI["games"][number] | undefined,
) => {
	if (!gameToUi) {
		// This loads next game and calls mergeGames internally
		await recomputeLocalUITeamOvrs();
		return;
	}

	const gamesToUi = [gameToUi];

	// Also show next game
	const upcomingGame = await getOneUpcomingGame();
	if (upcomingGame) {
		gamesToUi.push(upcomingGame);
	}

	await toUI("mergeGames", [gamesToUi]);
};

// If there was a play by play done for one of these games, get it
const findLivePlayByPlay = (results: GameResults[], gidOneGame: number) => {
	let raw;
	let url;

	for (const result of results) {
		if (result.playByPlay !== undefined) {
			raw = {
				gidOneGame,
				playByPlay: result.playByPlay,
			};
			url = helpers.leagueUrl(["live_game"]);
		}
	}

	return { raw, url };
};

const sendRealtimeUpdate = async (
	{ gidOneGame, playByPlay, conditions }: DayContext,
	results: GameResults[],
	updateEvents: UpdateEvents,
) => {
	if (gidOneGame === undefined || !playByPlay) {
		await toUI("realtimeUpdate", [updateEvents]);
		return;
	}

	const { raw, url } = findLivePlayByPlay(results, gidOneGame);

	// This is not ideal... it means no event will be sent to other open tabs. But I don't have a way of saying "send this update to all tabs except X" currently
	await toUI("realtimeUpdate", [updateEvents, url, raw], conditions);
};

// Delete finished games from schedule
const deleteFinishedGames = async (results: GameResults[]) => {
	for (const { gid } of results) {
		await idb.cache.schedule.delete(gid);
	}
};

// Writes everything the games changed, and tells the UI which injuries to show
const writeGameResults = async (ctx: DayContext, results: GameResults[]) => {
	const { conditions } = ctx;
	await prepareLiveSim(ctx, results);

	// Before writeGameStats, so injury is set correctly
	const { injuryTexts, pidsInjuredOneGameOrLess, stopPlay } =
		await writePlayerStats(results, conditions);

	const gameToUi = await writeResultStats(results, conditions);

	await deleteFinishedGames(results);

	// Invalidate leaders cache, if it exists
	local.seasonLeaders = undefined;

	await updateSeriesOrClinching(results, conditions);
	logInjuryTexts(injuryTexts, stopPlay, conditions);

	return { gameToUi, pidsInjuredOneGameOrLess };
};

type DayAftermath = {
	gameToUi: LocalStateUI["games"][number] | undefined;
	pidsInjuredOneGameOrLess: Set<number>;
};

const finishDayBookkeeping = async (
	{ gameToUi, pidsInjuredOneGameOrLess }: DayAftermath,
	dayOver: boolean,
	conditions: Conditions,
	updateEvents: UpdateEvents,
) => {
	if (dayOver) {
		await processDayOver(pidsInjuredOneGameOrLess, conditions, updateEvents);
	}

	await updateLeagueTopBar(gameToUi);

	await advStats();

	if (dayOver) {
		await college.onDayOver();
	}
};

const continueOrFinishDays = async (ctx: DayContext, playoffsOver: boolean) => {
	const { run, numDays, conditions } = ctx;

	if (numDays - 1 <= 0 || playoffsOver) {
		await finishDays(ctx, playoffsOver);
	} else {
		await playDays(run, numDays - 1, conditions);
	}
};

// Saves a vector of results objects for a day, as is output from simGames
const saveResults = async (
	ctx: DayContext,
	results: GameResults[],
	dayOver: boolean,
) => {
	const aftermath = await writeGameResults(ctx, results);

	const updateEvents: UpdateEvents = ["gameSim"];
	await finishDayBookkeeping(aftermath, dayOver, ctx.conditions, updateEvents);

	const playoffsOver =
		g.get("phase") === PHASE.PLAYOFFS && (await newSchedulePlayoffsDay());

	await sendRealtimeUpdate(ctx, results, updateEvents);

	await continueOrFinishDays(ctx, playoffsOver);
};

const simScheduledGame = (
	{ gidOneGame, playByPlay, conditions }: DayContext,
	game: ScheduleGame,
	teams: Record<number, LoadedTeam | undefined>,
) => {
	const doPlayByPlay = gidOneGame === game.gid && !!playByPlay;

	const teamsInput = [teams[game.homeTid]!, teams[game.awayTid]!] as [
		LoadedTeam,
		LoadedTeam,
	];

	const forceTie = game.forceWin === "tie";

	if (isForcedWin(game, forceTie)) {
		return simForcedGame(game, teamsInput, doPlayByPlay, forceTie, conditions);
	}
	return simNormalGame(game, teamsInput, doPlayByPlay);
};

// Simulates a day of games (whatever is in schedule) and passes the results to saveResults
const simGames = async (
	ctx: DayContext,
	schedule: ScheduleGame[],
	teams: Record<number, LoadedTeam | undefined>,
	dayOver: boolean,
) => {
	const results: GameResults[] = [];

	for (const game of schedule) {
		const result = simScheduledGame(ctx, game, teams);
		if (result) {
			results.push(result);
		}
	}

	await saveResults(ctx, results, dayOver);
};

// If live game sim, only do that one game, not the whole day
const getScheduleToPlay = async (gidOneGame: number | undefined) => {
	let schedule = await getSchedule(true);
	let dayOver = true;
	if (gidOneGame !== undefined) {
		const lengthBefore = schedule.length;
		schedule = schedule.filter((game) => game.gid === gidOneGame);
		const lengthAfter = schedule.length;

		if (lengthBefore - lengthAfter > 0) {
			dayOver = false;
		}
	}
	return { schedule, dayOver };
};

// Returns whether the next game is the trade deadline, which gets passed instead of played
const passTradeDeadlineIfNext = async (
	{ run, numDays, conditions }: DayContext,
	schedule: ScheduleGame[],
) => {
	const firstGame = schedule[0];
	if (!firstGame || !isTradeDeadline(firstGame.homeTid, firstGame.awayTid)) {
		return false;
	}

	await deleteScheduledTradeDeadline(firstGame.gid);
	await newPhase(PHASE.AFTER_TRADE_DEADLINE, conditions);
	await playDays(run, numDays - 1, conditions);
	return true;
};

const loadTeamsForSchedule = (
	schedule: ScheduleGame[],
	conditions: Conditions,
) => {
	const tids = new Set<number>();

	for (const matchup of schedule) {
		tids.add(matchup.homeTid);
		tids.add(matchup.awayTid);
	}

	return loadTeams(Array.from(tids), conditions);
};

// Sometimes the playoff schedule isn't made the day before, so make it now
// This works because there should always be games in the playoffs phase. The next phase will start before reaching this point when the playoffs are over.
const fillEmptyPlayoffSchedule = async (schedule: ScheduleGame[]) => {
	if (schedule.length > 0 || g.get("phase") !== PHASE.PLAYOFFS) {
		return schedule;
	}

	await newSchedulePlayoffsDay();
	return getSchedule(true);
};

// Simulates a day of games. If there are no games left, it calls finishDays.
// Promise is resolved after games are run
const playGames = async (ctx: DayContext) => {
	const { numDays, conditions, gidOneGame } = ctx;
	await updateStatus(`Playing (${helpers.daysLeft(false, numDays)})`);

	const { schedule: scheduled, dayOver } = await getScheduleToPlay(gidOneGame);

	if (await passTradeDeadlineIfNext(ctx, scheduled)) {
		return;
	}

	// This should also call finishDays after the playoffs end, because g.get("phase") will have been incremented by season.newSchedulePlayoffsDay after the previous day's games
	if (scheduled.length === 0 && g.get("phase") !== PHASE.PLAYOFFS) {
		return finishDays(ctx);
	}

	const schedule = await fillEmptyPlayoffSchedule(scheduled);
	const teams = await loadTeamsForSchedule(schedule, conditions);

	await simGames(ctx, schedule, teams, dayOver);
};

const abortForRosterError = async (
	{ run, conditions }: DayContext,
	userTeamSizeError: string,
) => {
	await run.finish();
	await updatePlayMenu();
	await updateStatus();
	logEvent(
		{
			type: "error",
			text: userTeamSizeError,
			saveToDb: false,
		},
		conditions,
	);
};

// Not sure why we get here sometimes, but we do
const finishEmptyRun = async (ctx: DayContext) => {
	const playoffsOver =
		g.get("phase") === PHASE.PLAYOFFS && (await newSchedulePlayoffsDay());
	await finishDays(ctx, playoffsOver);
};

// Returns whether the run ended without playing a day
const finishRunIfDone = async (ctx: DayContext) => {
	if (ctx.numDays <= 0) {
		await finishEmptyRun(ctx);
		return true;
	}

	// Keep playing, unless a stop was requested
	if (!ctx.run.shouldContinue()) {
		// Update UI if stopped
		await finishDays(ctx);
		return true;
	}
	return false;
};

// This simulates a day, including game simulation and any other bookkeeping that needs to be done
const runDay = async (ctx: DayContext) => {
	const userTeamSizeError = await checkRosterSizes("user");

	if (userTeamSizeError) {
		await abortForRosterError(ctx, userTeamSizeError);
		return;
	}

	await updatePlayMenu();

	if (await finishRunIfDone(ctx)) {
		return;
	}

	if (g.get("phase") !== PHASE.PLAYOFFS) {
		await checkRosterSizes("other");
	}

	await playGames(ctx);
};

// Plays one day, then calls itself for the next day, until run is finished
const playDays = async (
	run: SimRun,
	numDays: number,
	conditions: Conditions,
	gidOneGame?: number,
	playByPlay?: boolean,
) => {
	await runDay({ run, numDays, conditions, gidOneGame, playByPlay });
};

/**
 * Play one or more days of games, if no other sim is running.
 *
 * This also handles the case where there are no more games to be played by switching the phase to either the playoffs or before the draft, as appropriate.
 *
 * @memberOf core.game
 * @param {number} numDays An integer representing the number of days to be simulated. If numDays is larger than the number of days remaining, then all games will be simulated up until either the end of the regular season or the end of the playoffs, whichever happens first.
 * @param {number?} gidOneGame Game ID number if we just want to sim one game rather than the whole day. Must be defined if playByPlay is true.
 * @param {boolean?} playByPlay When true, an array of strings representing the play-by-play game simulation are included in the api.realtimeUpdate raw call.
 */
const play = async (
	numDays: number,
	conditions: Conditions,
	gidOneGame?: number,
	playByPlay?: boolean,
) => {
	await sim.run((run) =>
		playDays(run, numDays, conditions, gidOneGame, playByPlay),
	);
};

export default play;
