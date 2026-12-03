import { idb } from "../../db/idb.ts";
import type { ScheduleGame } from "../../../common/types/game.ts";

// For ASG and trade deadline, make absolutely sure they are alone. This shouldn't be necessary because addDaysToSchedule should handle it, but just in case...
const isSpecialGame = (game: ScheduleGame) =>
	game.homeTid < 0 || game.awayTid < 0;

// Only keep games from the first day, from unique teams (no 2 games in 1 day)
const takeFirstDay = (schedule: ScheduleGame[]) => {
	const partialSchedule: ScheduleGame[] = [];
	const tids = new Set<number>();
	for (const game of schedule) {
		const clashes = tids.has(game.homeTid) || tids.has(game.awayTid);
		const notAlone = isSpecialGame(game) && tids.size > 0;
		if (game.day !== schedule[0]!.day || clashes || notAlone) {
			break;
		}

		partialSchedule.push(game);
		tids.add(game.homeTid);
		tids.add(game.awayTid);

		if (isSpecialGame(game)) {
			break;
		}
	}
	return partialSchedule;
};

/**
 * Get an array of games from the schedule.
 *
 * @param {(IDBObjectStore|IDBTransaction|null)} options.ot An IndexedDB object store or transaction on schedule; if null is passed, then a new transaction will be used.
 * @param {boolean} options.oneDay Return just one day (true) or all days (false). Default false.
 * @return {Promise} Resolves to the requested schedule array.
 */
const getSchedule = async (
	oneDay: boolean = false,
): Promise<ScheduleGame[]> => {
	const schedule = await idb.cache.schedule.getAll();

	return oneDay && schedule[0] ? takeFirstDay(schedule) : schedule;
};

export default getSchedule;
