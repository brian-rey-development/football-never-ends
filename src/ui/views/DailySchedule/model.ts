import {
	upcomingRow,
	type PredictionSettings,
	isAllStarGame,
	isTradeDeadline,
} from "@fne/football";
import type { View } from "@fne/contract";
import { lineText, percentText } from "../Schedule/format.ts";
import { copy, fill } from "../../copy.ts";

export type DayView = View<"dailySchedule">;
export type UpcomingGame = DayView["upcoming"][number];
export type CompletedGame = DayView["completed"][number];

type Sides = { teams: readonly [{ tid: number }, { tid: number }] };

export const isEvent = ({ teams }: Sides) =>
	isAllStarGame(teams[0].tid, teams[1].tid) ||
	isTradeDeadline(teams[0].tid, teams[1].tid);

const involves = ({ teams }: Sides, tid: number) =>
	teams[0].tid === tid || teams[1].tid === tid;

// The user's own game leads the week, the rest keep the league's order
export const userFirst = <G extends Sides>(games: readonly G[], tid: number) =>
	games
		.filter((game) => !isEvent(game))
		.toSorted((a, b) => Number(involves(b, tid)) - Number(involves(a, tid)));

export const isPlayoffWeek = (view: DayView) =>
	view.completed.some((game) => game.playoffs) ||
	view.upcoming.some((game) => game.teams[0].playoffs !== undefined);

export const neighborDays = (view: DayView) => {
	const keys = view.days.map((d) => Number(d.key));
	const i = keys.indexOf(view.day);
	return {
		prev: i > 0 ? keys[i - 1] : undefined,
		next: i >= 0 ? keys[i + 1] : undefined,
	};
};

export const finalText = (overtimes: number) =>
	overtimes === 0
		? copy.liveGame.matchCenter.final
		: overtimes === 1
			? copy.dailySchedule.final.overtime
			: fill(copy.dailySchedule.final.overtimes, { n: overtimes });

export type Pick =
	| { favorite: number; line: string; chance: string; homeProb: number }
	| undefined;

// The favorite is named with its spread and win chance, so a reader never has to work out which side a sign belongs to
export const pickFor = (
	game: UpcomingGame,
	season: number,
	settings: PredictionSettings,
): Pick => {
	const home = upcomingRow(game, season, game.teams[0].tid, settings);
	if (home.line === undefined || home.winProb === undefined) {
		return undefined;
	}
	const homeFavored = home.winProb >= 0.5;
	return {
		favorite: game.teams[homeFavored ? 0 : 1].tid,
		line: lineText(-Math.abs(home.line)),
		chance: percentText(homeFavored ? home.winProb : 1 - home.winProb),
		homeProb: home.winProb,
	};
};
