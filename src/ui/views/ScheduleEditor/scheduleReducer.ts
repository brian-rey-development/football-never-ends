import {
	addDay,
	clearSchedule,
	deleteDay,
	deleteSpecial,
	dragDay,
	newGame,
	placeSpecial,
	swapDays,
	swapHomeAway,
	switchTeam,
} from "./scheduleOps.ts";
import type { Schedule, ScheduleAction } from "./types.ts";

export const scheduleReducer = (
	schedule: Schedule,
	action: ScheduleAction,
): Schedule => {
	switch (action.type) {
		case "delete":
			return schedule.filter((row) => {
				return row !== action.game;
			});
		case "swapHomeAway":
			return swapHomeAway(schedule, action.game);
		case "switchAwayTeam":
			return switchTeam(schedule, action.game, "away", action.away);
		case "switchHomeTeam":
			return switchTeam(schedule, action.game, "home", action.home);
		case "newGame":
			return newGame(schedule, action.day, action.away, action.home);
		case "deleteDay":
			return deleteDay(schedule, action.day);
		case "addDay":
			return addDay(schedule, action.day);
		case "dragDay":
			return dragDay(schedule, action.oldDay, action.newDay);
		case "swapDays":
			return swapDays(schedule, action.day1, action.day2);
		case "resetSchedule":
			return action.schedule;
		case "clearSchedule":
			return clearSchedule(schedule, action.maxDayAlreadyPlayed);
		case "deleteSpecial":
			return deleteSpecial(schedule, action.special);
		case "placeSpecial":
			return placeSpecial(schedule, action.special, action.value);
	}
};
