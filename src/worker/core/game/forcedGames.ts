import { getGameResult } from "./getGameResult.ts";
import { PHASE } from "../../../common/constants.ts";
import hasTies from "../season/hasTies.ts";
import type { GameResults, LoadedTeam } from "./types.ts";
import g from "../../util/g.ts";
import helpers from "../../util/helpers.ts";
import * as sim from "../../util/sim.ts";
import logEvent from "../../util/logEvent.ts";
import type { Conditions } from "../../../common/types/env.ts";
import type { ScheduleGame } from "../../../common/types/game.ts";
import allowForceTie from "../../../common/allowForceTie.ts";
import getWinner from "../../../common/getWinner.ts";

const FORCE_WIN_NUM_TRIES = 2000;
const START_CHANGING_HOME_COURT_ADVANTAGE = FORCE_WIN_NUM_TRIES / 4;

type ForcedHomeCourt = {
	homeCourtFactor: number;
	homeWonCounter: number;
};

// Scale from 1x to 3x linearly, after staying at 1x for some time
const linearHomeCourt = (
	i: number,
	prev: ForcedHomeCourt,
	forceWinHome: boolean,
): ForcedHomeCourt => {
	const factor =
		1 +
		(2 * (i - START_CHANGING_HOME_COURT_ADVANTAGE)) /
			(FORCE_WIN_NUM_TRIES - START_CHANGING_HOME_COURT_ADVANTAGE);

	return {
		homeCourtFactor: forceWinHome ? factor : 1 / factor,
		homeWonCounter: prev.homeWonCounter,
	};
};

// Keep track of homeWonCounter only after START_CHANGING_HOME_COURT_ADVANTAGE
const tieHomeCourt = (
	prev: ForcedHomeCourt,
	homeWonLastGame: boolean,
): ForcedHomeCourt => {
	const homeWonCounter = prev.homeWonCounter + (homeWonLastGame ? 1 : -1);

	// Scale from 1 to 3, where 3 happens when homeWonCounter is 1000
	const factor = 1 + Math.min(2, (Math.abs(homeWonCounter) * 2) / 1000);

	return {
		homeCourtFactor: homeWonCounter > 0 ? 1 / factor : factor,
		homeWonCounter,
	};
};

// Pushes the home court advantage further each try, so a forced result eventually happens
const nextForcedHomeCourt = (
	i: number,
	prev: ForcedHomeCourt,
	forceTie: boolean,
	forceWinHome: boolean,
	homeWonLastGame: boolean,
): ForcedHomeCourt => {
	if (i < START_CHANGING_HOME_COURT_ADVANTAGE) {
		return prev;
	}

	if (forceTie) {
		return tieHomeCourt(prev, homeWonLastGame);
	}

	return linearHomeCourt(i, prev, forceWinHome);
};

const describeForcedResult = (game: ScheduleGame, forceWinHome: boolean) => {
	const teamInfoCache = g.get("teamInfoCache");

	if (game.forceWin === "tie") {
		const t = teamInfoCache[game.homeTid]!;
		const t2 = teamInfoCache[game.awayTid]!;
		return `the ${t.region} ${t.name} tied the ${t2.region} ${t2.name}`;
	}

	const otherTid = forceWinHome ? game.awayTid : game.homeTid;
	const t = teamInfoCache[game.forceWin!]!;
	const t2 = teamInfoCache[otherTid]!;
	return `the ${t.region} ${t.name} beat the ${t2.region} ${t2.name}`;
};

const logForceWinFailure = (
	game: ScheduleGame,
	forceWinHome: boolean,
	conditions: Conditions,
) => {
	const suffix = describeForcedResult(game, forceWinHome);
	const tries = helpers.numberWithCommas(FORCE_WIN_NUM_TRIES);

	logEvent(
		{
			type: "error",
			text: `Could not find a simulation in ${tries} tries where ${suffix}.`,
			showNotification: true,
			persistent: true,
			saveToDb: false,
		},
		conditions,
	);
	sim.requestStop();
};

const isForcedOutcome = (
	game: ScheduleGame,
	forceTie: boolean,
	wonTid: number | undefined,
) =>
	(forceTie && wonTid === undefined) || (!forceTie && wonTid === game.forceWin);

type ForcedSearch = {
	game: ScheduleGame;
	teamsInput: [LoadedTeam, LoadedTeam];
	doPlayByPlay: boolean;
	forceTie: boolean;
	forceWinHome: boolean;
};

const outcomeOf = (result: GameResults) => {
	const winner = getWinner([result.team[0].stat, result.team[1].stat]);
	const decided = winner === 0 || winner === 1;
	return {
		wonTid: decided ? result.team[winner].id : undefined,
		homeWon: decided ? winner === 0 : undefined,
	};
};

// Each attempt plays the game on its own stream, so the search does not replay one result until the home court shift starts
const simForcedAttempt = (
	search: ForcedSearch,
	homeCourtFactor: number,
	attempt: number,
) => {
	const result = getGameResult({
		gid: search.game.gid,
		day: search.game.day,
		teams: helpers.deepCopy(search.teamsInput), // So stats start at 0 each time
		doPlayByPlay: search.doPlayByPlay,
		homeCourtFactor,
		attempt,
	});
	return { result, ...outcomeOf(result) };
};

const searchForcedResult = (search: ForcedSearch) => {
	let homeCourt: ForcedHomeCourt = { homeCourtFactor: 1, homeWonCounter: 0 };
	let homeWonLastGame = false;

	for (let i = 0; i < FORCE_WIN_NUM_TRIES; i++) {
		homeCourt = nextForcedHomeCourt(
			i,
			homeCourt,
			search.forceTie,
			search.forceWinHome,
			homeWonLastGame,
		);
		const attempt = simForcedAttempt(search, homeCourt.homeCourtFactor, i);
		homeWonLastGame = attempt.homeWon ?? homeWonLastGame;

		if (isForcedOutcome(search.game, search.forceTie, attempt.wonTid)) {
			return Object.assign(attempt.result, { forceWin: i + 1 });
		}
	}
};

// God mode: keeps simulating the game until the forced winner (or tie) comes out
export const simForcedGame = (
	game: ScheduleGame,
	teamsInput: [LoadedTeam, LoadedTeam],
	doPlayByPlay: boolean,
	forceTie: boolean,
	conditions: Conditions,
) => {
	const forceWinHome = game.forceWin === game.homeTid;
	const search = { game, teamsInput, doPlayByPlay, forceTie, forceWinHome };

	const result = searchForcedResult(search);
	if (result) {
		return result;
	}

	logForceWinFailure(game, forceWinHome, conditions);
};

// Only do neutralSite when not forcing a win, since forcing a win uses homeCourtFactor and I don't want to worry about how that interacts with neutralSite
export const simNormalGame = (
	game: ScheduleGame,
	teamsInput: [LoadedTeam, LoadedTeam],
	doPlayByPlay: boolean,
) => {
	const neutralSite =
		g.get("phase") === PHASE.PLAYOFFS &&
		(g.get("neutralSite") === "playoffs" ||
			(g.get("neutralSite") === "finals" && game.finals));

	return getGameResult({
		gid: game.gid,
		day: game.day,
		teams: teamsInput,
		doPlayByPlay,
		neutralSite,
	});
};

export const isForcedWin = (game: ScheduleGame, forceTie: boolean) => {
	const invalidForceTie =
		forceTie &&
		!allowForceTie({
			homeTid: game.homeTid,
			awayTid: game.awayTid,
			ties: hasTies("current"),
			phase: g.get("phase"),
		});

	return g.get("godMode") && game.forceWin !== undefined && !invalidForceTie;
};
