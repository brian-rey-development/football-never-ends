import type { ScheduleAction, ScheduleDay } from "./types.ts";

const SWAPPED_ROWS = 2;

// A drag moves one day and shifts the days between, a click on two handles swaps just those two, and both arrive as the new order of the rows
export const reorderAction = (
	before: ScheduleDay[],
	after: ScheduleDay[],
): ScheduleAction | undefined => {
	const changed = before.flatMap((row, i) => (after[i] === row ? [] : [i]));
	const first = changed[0];
	const last = changed.at(-1);
	if (first === undefined || last === undefined || first === last) {
		return undefined;
	}
	const day1 = before[first]!.day;
	const day2 = before[last]!.day;
	if (changed.length === SWAPPED_ROWS) {
		return { type: "swapDays", day1, day2 };
	}
	return after[last] === before[first]
		? { type: "dragDay", oldDay: day1, newDay: day2 }
		: { type: "dragDay", oldDay: day2, newDay: day1 };
};

export const hasPlayedGame = (row: ScheduleDay) =>
	Object.values(row.gamesByAwayTid).some((game) => game.type === "completed");
