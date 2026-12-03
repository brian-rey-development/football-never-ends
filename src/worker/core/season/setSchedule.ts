import { idb } from "../../db/idb.ts";
import g from "../../util/g.ts";
import type {
	ScheduleGame,
	ScheduleGameWithoutKey,
} from "../../../common/types/game.ts";
import addDaysToSchedule from "./addDaysToSchedule.ts";
import { PHASE } from "../../../common/constants.ts";
import { isFinals } from "./isFinals.ts";
import { recomputeLocalUITeamOvrs } from "../../util/recomputeLocalUITeamOvrs.ts";

const makePlayoffsKey = (game: ScheduleGameWithoutKey) =>
	JSON.stringify([game.homeTid, game.awayTid]);

// If live simming an individual playoff game, setSchedule gets called afterwards with the remaining games that day. But that means it forgets forceWin! So we need to keep track of old forceWin values. Same with gid, which messes with LeagueTopBar if it changes.
const getOldPlayoffGames = async () => {
	const oldPlayoffGames: Record<string, ScheduleGame> = {};
	for (const game of await idb.cache.schedule.getAll()) {
		oldPlayoffGames[makePlayoffsKey(game)] = game;
	}
	return oldPlayoffGames;
};

// Finals is tracked along with neutralSite
const restorePlayoffGame = (
	game: ScheduleGameWithoutKey,
	oldGame: ScheduleGame | undefined,
	finals: boolean,
) => {
	if (oldGame) {
		game.day = oldGame.day;
		game.gid = oldGame.gid;
		game.forceWin = oldGame.forceWin;
	}
	if (finals) {
		game.finals = true;
	}
};

/**
 * Save the schedule to the database, overwriting what's currently there.
 *
 * @param {Array} tids A list of lists, each containing the team IDs of the home and
        away teams, respectively, for every game in the season, respectively.
 * @return {Promise}
 */
const setSchedule = async (tids: [number, number][]) => {
	const playoffs = g.get("phase") === PHASE.PLAYOFFS;
	const oldPlayoffGames = playoffs ? await getOldPlayoffGames() : {};

	await idb.cache.schedule.clear();

	const finals = playoffs && (await isFinals());
	const games = tids.map(([homeTid, awayTid]) => ({ homeTid, awayTid }));
	const schedule = addDaysToSchedule(games, await idb.cache.games.getAll());
	if (playoffs) {
		for (const game of schedule) {
			restorePlayoffGame(game, oldPlayoffGames[makePlayoffsKey(game)], finals);
		}
	}

	await idb.cache.schedule.addAll(schedule);

	await recomputeLocalUITeamOvrs();
};

export default setSchedule;
