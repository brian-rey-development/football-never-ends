import { clamp } from "@fne/kernel";
import { ALL_STAR_GAME_TIDS, TRADE_DEADLINE_TIDS } from "@fne/football";
import { orderBy } from "../../../common/utils.ts";
import { copy, fill } from "../../copy.ts";
import { showNotification } from "../../util/showNotification.ts";
import type { ActualGame, Schedule, SpecialType, Team } from "./types.ts";

export const deleteSpecial = (schedule: Schedule, type: SpecialType) => {
	let day: number | undefined;
	return schedule
		.filter((row) => {
			if (row.type === type) {
				day = row.day;
				return false;
			}
			return true;
		})
		.map((game) => {
			if (day === undefined || game.day <= day) {
				return game;
			}

			return {
				...game,
				day: game.day - 1,
			};
		});
};

const addGameOnDayByItself = (
	schedule: Schedule,
	gameToAdd: Schedule[number],
) => {
	let added = false;
	const scheduleWithNewDay = schedule.flatMap((game) => {
		if (game.day < gameToAdd.day) {
			return game;
		}

		if (!added) {
			added = true;
			return [
				gameToAdd,
				{
					...game,
					day: game.day + 1,
				},
			];
		}

		return {
			...game,
			day: game.day + 1,
		};
	});

	if (!added) {
		added = true;
		scheduleWithNewDay.push(gameToAdd);
	}

	return scheduleWithNewDay;
};

const notifyPlaceSpecial = (type: SpecialType, day: number) => {
	// Without setTimeout, React complains about updating another component when rendering
	setTimeout(() => {
		showNotification({
			type: "info",
			text: fill(copy.scheduleEditor.placed, {
				name:
					type === "allStarGame"
						? copy.scheduleEditor.allStarGame
						: copy.scheduleEditor.tradeDeadline,
				day,
			}),
		});
	});
};

export const swapHomeAway = (schedule: Schedule, target: ActualGame) =>
	schedule.map((row) => {
		if (row !== target) {
			return row;
		}

		return {
			...row,
			awayAbbrev: row.homeAbbrev,
			awayTid: row.homeTid,
			homeAbbrev: row.awayAbbrev,
			homeTid: row.awayTid,
		};
	});

export const switchTeam = (
	schedule: Schedule,
	target: ActualGame,
	side: "away" | "home",
	team: Team,
) =>
	schedule.map((row) => {
		if (row !== target) {
			return row;
		}

		// New team means forceWin may no longer apply
		if (row.forceWin !== undefined) {
			delete row.forceWin;
		}

		return side === "away"
			? {
					...row,
					awayAbbrev: team.seasonAttrs.abbrev,
					awayTid: team.tid,
				}
			: {
					...row,
					homeAbbrev: team.seasonAttrs.abbrev,
					homeTid: team.tid,
				};
	});

export const newGame = (
	schedule: Schedule,
	day: number,
	away: Team,
	home: Team,
) =>
	orderBy(
		[
			...schedule,
			{
				type: "game" as const,
				day,
				awayAbbrev: away.seasonAttrs.abbrev,
				awayTid: away.tid,
				homeAbbrev: home.seasonAttrs.abbrev,
				homeTid: home.tid,
			},
		],
		["day"],
	);

export const deleteDay = (schedule: Schedule, day: number) =>
	schedule
		.filter((game) => game.day !== day)
		.map((game) => {
			if (game.day < day) {
				return game;
			}

			return {
				...game,
				day: game.day - 1,
			};
		});

export const addDay = (schedule: Schedule, day: number) => {
	const placeholderGame = {
		type: "placeholder",
		day,
	} as const;
	return addGameOnDayByItself(schedule, placeholderGame);
};

const dragDayOf = (
	game: Schedule[number],
	oldDay: number,
	newDay: number,
): Schedule[number] => {
	const minDay = Math.min(newDay, oldDay);
	const maxDay = Math.max(newDay, oldDay);

	if (game.day < minDay || game.day > maxDay) {
		return game;
	}

	if (game.day === oldDay) {
		return {
			...game,
			day: newDay,
		};
	}

	// By now it means we are in between newDay and oldDay
	return {
		...game,
		day: newDay > oldDay ? game.day - 1 : game.day + 1,
	};
};

export const dragDay = (schedule: Schedule, oldDay: number, newDay: number) =>
	orderBy(
		schedule.map((game) => dragDayOf(game, oldDay, newDay)),
		["day"],
	);

export const swapDays = (schedule: Schedule, day1: number, day2: number) =>
	orderBy(
		schedule.map((game) => {
			if (game.day === day1) {
				return {
					...game,
					day: day2,
				};
			}

			if (game.day === day2) {
				return {
					...game,
					day: day1,
				};
			}

			return game;
		}),
		["day"],
	);

export const clearSchedule = (
	schedule: Schedule,
	maxDayAlreadyPlayed: number,
) => {
	// Can't clear completed games! Not sure why any is needed
	const newSchedule: Schedule = schedule.filter(
		(game) => game.type === "completed",
	);

	if (newSchedule.length === 0) {
		// If no games, need a placeholder so games can be added
		newSchedule.push({
			type: "placeholder",
			day: maxDayAlreadyPlayed + 1,
		});
	}

	return newSchedule;
};

const makeSpecialGame = (special: SpecialType): Schedule[number] =>
	special === "allStarGame"
		? {
				type: "allStarGame",
				day: 0,
				homeTid: ALL_STAR_GAME_TIDS[0],
				awayTid: ALL_STAR_GAME_TIDS[1],
			}
		: {
				type: "tradeDeadline",
				day: 0,
				homeTid: TRADE_DEADLINE_TIDS[0],
				awayTid: TRADE_DEADLINE_TIDS[1],
			};

const insertSpecial = (
	newSchedule: Schedule,
	specialGame: Schedule[number],
	existingGame: Schedule[number] | undefined,
) => {
	if (!existingGame) {
		specialGame.day = (newSchedule.at(-1)?.day ?? 0) + 1;

		return [...newSchedule, specialGame];
	}
	if (existingGame.type === "placeholder") {
		specialGame.day = existingGame.day;

		return newSchedule.map((game) => {
			if (game === existingGame) {
				return specialGame;
			}

			return game;
		});
	}
	if (existingGame.type === "completed") {
		// Put after any completed days
		const lastCompletedGame = newSchedule.findLast(
			(game) => game.type === "completed",
		)!;
		specialGame.day = lastCompletedGame.day + 1;

		return addGameOnDayByItself(newSchedule, specialGame);
	}
	specialGame.day = existingGame.day + 1;

	return addGameOnDayByItself(newSchedule, specialGame);
};

export const placeSpecial = (
	schedule: Schedule,
	special: SpecialType,
	value: number,
) => {
	// Delete any existing ones
	const newSchedule = deleteSpecial(schedule, special);

	const index = Math.round(clamp(value, 0, 1) * newSchedule.length);

	const existingGame = newSchedule[index] ?? newSchedule[index - 1];
	const specialGame = makeSpecialGame(special);
	const result = insertSpecial(newSchedule, specialGame, existingGame);

	notifyPlaceSpecial(special, specialGame.day);

	return result;
};
