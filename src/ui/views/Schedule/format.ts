import { clamp, signed } from "@fne/kernel";
import type { ScheduleGame } from "@fne/football";
import { helpers } from "../../util/helpers.ts";
import { copy, fill } from "../../copy.ts";

const EN_DASH = "–";
const MIN_PERCENT = 1;
const MAX_PERCENT = 99;
const HALF_POINT = 2;

type Counts = { won: number; lost: number; tied: number };

export const recordText = ({ won, lost, tied }: Counts) =>
	[won, lost, ...(tied > 0 ? [tied] : [])].join(EN_DASH);

export const scoreText = (a: number, b: number) => `${a}${EN_DASH}${b}`;

// A game in the future is never certain, so the percent stays between 1 and 99
export const percentText = (prob: number) =>
	`${clamp(Math.round(prob * 100), MIN_PERCENT, MAX_PERCENT)}%`;

export const lineText = (line: number) => {
	const rounded = Math.round(line * HALF_POINT) / HALF_POINT;
	return rounded === 0
		? copy.schedule.matchup.pickEm
		: signed(rounded, rounded % 1 === 0 ? 0 : 1);
};

export const winRate = ({ won, lost, tied }: Counts) => {
	const games = won + lost + tied;
	return games === 0 ? undefined : (won + tied / 2) / games;
};

export const rateText = (rate: number) =>
	rate.toFixed(3).replace(/^0(?=\.)/, "");

export const boxScoreUrl = (tid: number, game: ScheduleGame) =>
	helpers.leagueUrl([
		"game_log",
		helpers.getTeamUrlPart(tid),
		game.season,
		game.gid,
	]);

export const weekLabel = (game: ScheduleGame) =>
	game.week === undefined
		? copy.terms.playoffs.label
		: fill(copy.gameShared.weekNumber, { week: game.week });
