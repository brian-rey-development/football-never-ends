import type {
	Game,
	ScheduleGameWithoutKey,
} from "../../../common/types/game.ts";
import g from "../../util/g.ts";
import { isAllStarGame, isTradeDeadline } from "@fne/football";

// If there are other games in already played this season, start after that day
const getFirstDay = (existingGames: Game[] | undefined) => {
	const season = g.get("season");
	const playedDays = (existingGames ?? [])
		.filter((game) => game.season === season)
		.flatMap((game) => (typeof game.day === "number" ? [game.day] : []));
	return playedDays.reduce((first, day) => Math.max(first, day + 1), 1);
};

type DayState = {
	day: number;
	dayTids: Set<number>;
	prevDayAllStarGame: boolean;
	prevDayTradeDeadline: boolean;
};

type GameTids = {
	homeTid: number;
	awayTid: number;
};

// Advances the day when a team plays twice or a special game needs a day of its own
const placeGame = (state: DayState, { homeTid, awayTid }: GameTids) => {
	const allStarGame = isAllStarGame(homeTid, awayTid);
	const tradeDeadline = isTradeDeadline(homeTid, awayTid);
	const startsNewDay =
		state.dayTids.has(homeTid) ||
		state.dayTids.has(awayTid) ||
		allStarGame ||
		state.prevDayAllStarGame ||
		tradeDeadline ||
		state.prevDayTradeDeadline;
	if (startsNewDay) {
		state.day += 1;
		state.dayTids.clear();
	}

	state.dayTids.add(homeTid);
	state.dayTids.add(awayTid);
	state.prevDayAllStarGame = allStarGame;
	state.prevDayTradeDeadline = tradeDeadline;
};

const addDaysToSchedule = (
	games: GameTids[],
	existingGames?: Game[],
): ScheduleGameWithoutKey[] => {
	const state: DayState = {
		day: getFirstDay(existingGames),
		dayTids: new Set<number>(),
		prevDayAllStarGame: false,
		prevDayTradeDeadline: false,
	};

	return games.map((game) => {
		placeGame(state, game);
		return { ...game, day: state.day };
	});
};

export default addDaysToSchedule;
