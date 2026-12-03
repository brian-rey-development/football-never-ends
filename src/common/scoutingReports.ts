import { BUDGET_LEVEL_SCALE, levelToEffect } from "@fne/football";
import { PHASE } from "./constants.ts";
import type { Phase } from "./types/phase.ts";

const REPORTS_PER_WEEK_MIN = 2;
const REPORTS_PER_WEEK_MAX = 8;

// Precision one report adds, in the units of SCOUTING_CONSTANTS in the worker. At the default budget level one report takes a prospect from sd 10 to about 6, and three reports to about 4, because precisions add.
const REPORT_PRECISION_BASE = 0.0175;
const REPORT_PRECISION_SLOPE = 0.008;

// A week in the regular season is a game week in football. Other sports play more often, so a week there is a run of days.
export const DAYS_PER_WEEK = 1;

// levelToEffect runs from -BUDGET_LEVEL_SCALE at the lowest level to this at the highest
const EFFECT_MIN = -BUDGET_LEVEL_SCALE;
const EFFECT_MAX = BUDGET_LEVEL_SCALE * Math.tanh(2);

export const getReportsPerWeek = (level: number) => {
	const share = (levelToEffect(level) - EFFECT_MIN) / (EFFECT_MAX - EFFECT_MIN);
	const range = REPORTS_PER_WEEK_MAX - REPORTS_PER_WEEK_MIN;
	return Math.round(REPORTS_PER_WEEK_MIN + range * share);
};

export const getReportPrecision = (level: number) =>
	REPORT_PRECISION_BASE + REPORT_PRECISION_SLOPE * levelToEffect(level);

// AI teams spend the same weekly capacity as the user, on the players whose uncertainty matters most to them. The pool of players they choose from is capped to the best of them by what the market thinks, and in the draft it is the prospects around the team's picks, this many on each side.
export const AI_CANDIDATE_POOL = 60;
export const AI_DRAFT_HALF_WINDOW = 8;

// Free agency has days and no game weeks, so a week there is this many days
export const FREE_AGENCY_DAYS_PER_WEEK = 7;

// How many days make a week of scouting in a phase, or nothing for a phase whose days do not. The user's scouts and every AI team's keep time with this one function, so they have the same number of weeks.
export const getDaysPerWeek = (phase: Phase): number | undefined => {
	if (phase === PHASE.FREE_AGENCY) {
		return FREE_AGENCY_DAYS_PER_WEEK;
	}
	const inSeason: Phase[] = [
		PHASE.REGULAR_SEASON,
		PHASE.AFTER_TRADE_DEADLINE,
		PHASE.PLAYOFFS,
	];
	return inSeason.includes(phase) ? DAYS_PER_WEEK : undefined;
};

// One day on, how far into the week the scouts are and whether a new week has begun
export const stepScoutingDay = (phase: Phase, daysIntoWeek: number) => {
	const perWeek = getDaysPerWeek(phase);
	if (perWeek === undefined) {
		return { daysIntoWeek, newWeek: false };
	}
	const days = daysIntoWeek + 1;
	return days >= perWeek
		? { daysIntoWeek: 0, newWeek: true }
		: { daysIntoWeek: days, newWeek: false };
};
