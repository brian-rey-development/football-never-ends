import type { GameSimHost } from "./host.ts";

export type PeriodsHost = Pick<GameSimHost, "settings" | "settings">;

export const isFirstPeriodAfterHalftime = (
	sim: PeriodsHost,
	quarter: number,
) => {
	return (
		sim.settings.numPeriods % 2 === 0 &&
		quarter === sim.settings.numPeriods / 2 + 1
	);
};

// Overtime is structured like repeated games of numPeriods periods each, so the 1st period and the period after halftime start with a kickoff, and other periods continue the previous possession
const overtimePeriodWithinGame = (sim: PeriodsHost, overtimes: number) => {
	return ((overtimes - 1) % sim.settings.numPeriods) + 1;
};

export const overtimeStartsWithKickoff = (
	sim: PeriodsHost,
	overtimes: number,
) => {
	const period = overtimePeriodWithinGame(sim, overtimes);
	return period === 1 || isFirstPeriodAfterHalftime(sim, period);
};

export const kickoffAfterEndOfPeriod = (sim: PeriodsHost, quarter: number) => {
	if (quarter < sim.settings.numPeriods) {
		return isFirstPeriodAfterHalftime(sim, quarter + 1);
	}

	const nextOvertimes = quarter - sim.settings.numPeriods + 1;
	return (
		nextOvertimes > sim.settings.maxOvertimes ||
		overtimeStartsWithKickoff(sim, nextOvertimes)
	);
};
