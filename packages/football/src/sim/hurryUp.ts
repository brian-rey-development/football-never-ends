import type { Rng } from "@fne/kernel";
import {
	CHASE_PACE,
	CLOCK_KEEPER_PACE,
	HURRY_UP_TIMING,
	STEADY_PACE,
	TIMEOUT_LAG,
} from "../generated/clockFit.ts";
import type { ChaseCell } from "./clockRules.ts";

const timingFor = (isRun: boolean) =>
	isRun ? HURRY_UP_TIMING.run : HURRY_UP_TIMING.dropback;

const secondsBetween = (
	{
		minSeconds,
		maxSeconds,
	}: {
		minSeconds: number;
		maxSeconds: number;
	},
	rng: Rng,
) => minSeconds + Math.floor(rng() * (maxSeconds - minSeconds + 1));

export const hurryUpStaysRunning = (isRun: boolean, rng: Rng = Math.random) =>
	rng() < timingFor(isRun).stayRunning;

export const hurryUpSecondsBetweenPlays = (
	isRun: boolean,
	rng: Rng = Math.random,
) => secondsBetween(timingFor(isRun), rng);

export const steadySecondsBetweenPlays = (
	isRun: boolean,
	keeper = false,
	rng: Rng = Math.random,
) => {
	const pace = keeper ? CLOCK_KEEPER_PACE : STEADY_PACE;
	return secondsBetween(isRun ? pace.run : pace.dropback, rng);
};

export const chaseSecondsBetweenPlays = (
	{ deficit, bucket }: ChaseCell,
	rng: Rng = Math.random,
) => {
	const pace = CHASE_PACE[deficit]?.[bucket];
	if (pace === undefined) {
		throw new RangeError(
			`No chase pace for deficit ${deficit}, bucket ${bucket}`,
		);
	}
	return secondsBetween(pace, rng);
};

export const timeoutLagSeconds = (phase: number, rng: Rng = Math.random) => {
	const lag = TIMEOUT_LAG[phase];
	if (lag === undefined) {
		throw new RangeError(`No timeout lag for phase ${phase}`);
	}
	return secondsBetween(lag, rng);
};
