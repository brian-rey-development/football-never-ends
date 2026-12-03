import { PHASE } from "../../../../common/constants.ts";
import type { Phase } from "../../../../common/types/phase.ts";
import { WEEK_INDEX_PER_SEASON } from "../kernel/memory.ts";

export const MAX_GAME_WEEK = 19;

export const OFFSEASON_WEEK: Partial<Record<Phase, number>> = {
	[PHASE.DRAFT_LOTTERY]: 21,
	[PHASE.DRAFT]: 22,
	[PHASE.AFTER_DRAFT]: 23,
	[PHASE.RESIGN_PLAYERS]: 24,
	[PHASE.FREE_AGENCY]: 25,
};

const IN_SEASON: ReadonlySet<Phase> = new Set([
	PHASE.REGULAR_SEASON,
	PHASE.AFTER_TRADE_DEADLINE,
	PHASE.PLAYOFFS,
]);

export const weekOf = (phase: Phase, gamesPlayed: number) => {
	const offseason = OFFSEASON_WEEK[phase];
	if (offseason !== undefined) {
		return offseason;
	}
	return IN_SEASON.has(phase) ? Math.min(gamesPlayed, MAX_GAME_WEEK) : 0;
};

export const weekIndexOf = (season: number, week: number) =>
	season * WEEK_INDEX_PER_SEASON + week;

export const lastSeasonOf = (season: number, phase: Phase) =>
	phase >= PHASE.DRAFT_LOTTERY ? season : season - 1;
