import type { ActualGame, Schedule, ScheduleDay } from "./types.ts";

const isActualGame = (game: Schedule[number]): game is ActualGame =>
	game.type === "game" || game.type === "completed";

const emptyDay = (day: number): ScheduleDay => ({
	day,
	gamesByAwayTid: {},
	gamesByHomeTid: {},
	special: undefined,
});

const firstDay = (game: Schedule[number]): ScheduleDay => {
	if (isActualGame(game)) {
		return {
			day: game.day,
			gamesByAwayTid: { [game.awayTid]: game },
			gamesByHomeTid: { [game.homeTid]: game },
			special: undefined,
		};
	}
	return {
		day: game.day,
		gamesByAwayTid: {},
		gamesByHomeTid: {},
		special: game.type === "placeholder" ? undefined : game.type,
	};
};

const addActualGame = (day: ScheduleDay, game: ActualGame) => {
	day.gamesByAwayTid[game.awayTid] = game;
	day.gamesByHomeTid[game.homeTid] = game;
};

const addToSharedDay = (currentDay: ScheduleDay, game: Schedule[number]) => {
	if (
		game.type !== "placeholder" &&
		(currentDay.gamesByHomeTid[game.homeTid] ||
			currentDay.gamesByHomeTid[game.awayTid] ||
			currentDay.gamesByAwayTid[game.homeTid] ||
			currentDay.gamesByAwayTid[game.awayTid])
	) {
		throw new Error(`Team ${game.homeTid} has two games on day ${game.day}`);
	}
	if (game.type !== "game") {
		throw new Error(
			"All-Star Game and Trade Deadline must be on their own days",
		);
	}
	addActualGame(currentDay, game);
};

const addToDay = (currentDay: ScheduleDay, game: Schedule[number]) => {
	if (isActualGame(game)) {
		addActualGame(currentDay, game);
	} else if (game.type !== "placeholder") {
		currentDay.special = game.type;
	}
};

const appendGame = (scheduleByDay: ScheduleDay[], game: Schedule[number]) => {
	let currentDay = scheduleByDay.at(-1)!;
	if (currentDay.day > game.day) {
		throw new Error("Schedule is not sorted by day");
	}

	// Add blank days up to this game, if necessary
	let day = currentDay.day;
	let newDay = true;
	while (day < game.day) {
		day += 1;
		newDay = true;

		currentDay = emptyDay(day);
		scheduleByDay.push(currentDay);
	}

	if (game.type === "placeholder") {
		return;
	}

	if (newDay) {
		addToDay(currentDay, game);
	} else {
		addToSharedDay(currentDay, game);
	}
};

export const buildScheduleByDay = (schedule: Schedule) => {
	const scheduleByDay: ScheduleDay[] = [];
	for (const game of schedule) {
		if (scheduleByDay.length === 0) {
			scheduleByDay.push(firstDay(game));
		} else {
			appendGame(scheduleByDay, game);
		}
	}
	return scheduleByDay;
};
