import getSchedule from "./getSchedule.ts";
import { isAllStarGame, isTradeDeadline } from "@fne/football";

type Target = number | "allStarGame" | "tradeDeadline";
type Game = Awaited<ReturnType<typeof getSchedule>>[number];

const matchesTarget = (game: Game, target: Target) => {
	if (typeof target === "number") {
		return game.gid === target;
	}
	return target === "allStarGame"
		? isAllStarGame(game.homeTid, game.awayTid)
		: isTradeDeadline(game.homeTid, game.awayTid);
};

const getDaysUntilTarget = (schedule: Game[], target: Target) => {
	const game = schedule.find((g) => matchesTarget(g, target));
	if (!schedule[0] || !game) {
		throw new Error(`getDaysLeftSchedule did not find target "${target}"`);
	}
	return game.day - schedule[0].day;
};

/**
 * Get the number of days left in the regular season schedule.
 *
 * @memberOf core.season
 * @return {Promise} The number of days left in the schedule.
 */
const getDaysLeftSchedule = async (target?: Target) => {
	const schedule = await getSchedule();

	if (target !== undefined) {
		return getDaysUntilTarget(schedule, target);
	}

	if (!schedule[0]) {
		return 0;
	}

	return schedule.at(-1)!.day - schedule[0].day + 1;
};

export default getDaysLeftSchedule;
