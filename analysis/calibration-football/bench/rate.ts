import type { MetricUnit } from "../types.ts";

export type RateUnit = Exclude<MetricUnit, "corr">;

export type Rate = {
	id: string;
	name: string;
	group: string;
	unit: RateUnit;
	target: number;
	se: number;
};

// A rate passes when the simulation lands within three standard errors of the difference between its sample and the nflverse one, which keeps a correct engine from failing a rate more than about once in 370 runs
export const TOLERANCE_Z = 3;

// Where the standard error is tiny or zero, a rate still gets a band of its own unit, so a rate that nflverse measured at 0 does not need an exact 0
export const TOLERANCE_FLOORS: Record<RateUnit, number> = {
	pct: 0.5,
	yds: 0.05,
	pts: 0.2,
	count: 0.02,
};

export type Judgement = {
	rate: Rate;
	observed: number | null;
	tolerance: number;
	pass: boolean;
};

// The nflverse standard error belongs to a sample of nflGames games. The simulated sample of games has a standard error that is larger or smaller by the square root of the ratio of the two sizes, and the two errors add in squares
export const toleranceFor = (
	rate: Rate,
	games: number,
	nflGames: number,
): number =>
	Math.max(
		TOLERANCE_FLOORS[rate.unit],
		TOLERANCE_Z * rate.se * Math.sqrt(1 + nflGames / games),
	);

export const judge = (
	rate: Rate,
	observed: number | null,
	games: number,
	nflGames: number,
): Judgement => {
	const tolerance = toleranceFor(rate, games, nflGames);
	return {
		rate,
		observed,
		tolerance,
		pass: observed !== null && Math.abs(observed - rate.target) <= tolerance,
	};
};
