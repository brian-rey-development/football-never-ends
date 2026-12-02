import type { CollegeTeam } from "../types.ts";
import type { SeasonInjury } from "../roster/injuries.ts";
import type { ScheduledGame } from "../schedule/schedule.ts";
import type { GameResult } from "./statLines.ts";

export type LoggedInjury = SeasonInjury & { week: number };

export type WeekResult = {
	week: number;
	// What was scheduled, in the order of `games`
	scheduled: ScheduledGame[];
	games: GameResult[];
	injuries: LoggedInjury[];
	// Injuries still running after the week, which is all the next week needs to know about this one
	active: SeasonInjury[];
};

export type SeasonSim = {
	season: number;
	schedule: ScheduledGame[];
	weeks: WeekResult[];
	records: Map<number, { won: number; lost: number }>;
	totals: Map<number, Record<string, number>>;
	injuries: LoggedInjury[];
};

// What folding a played week changes, which is all a season needs to know of the weeks behind it
export type SeasonProgress = {
	sim: SeasonSim;
	active: SeasonInjury[];
	nextWeek: number;
};

/** What a college season is played from. The row of a player is the caller's, so the caller names it. */
export type SeasonInput<PlayerRow> = {
	season: number;
	leagueSeed: number;
	teams: CollegeTeam[];
	players: PlayerRow[];
};
