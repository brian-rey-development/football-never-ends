import { clamp, goldenHash, uint32ToUnit } from "@fne/kernel";
import type { TeamTraits } from "./traits.ts";

// An integer hash of the pid, so a contract nudge needs no Math.random draw
export const ditherOf = (pid: number): number => uint32ToUnit(goldenHash(pid));

// marketReserve is the share of the cap a small market leaves unspent, and it adds to what a careful GM already keeps back
export const capCeiling = (
	salaryCap: number,
	team: TeamTraits | undefined,
	marketReserve = 0,
): number => {
	const fraction = (team?.knobs.capReserveFraction ?? 0) + marketReserve;
	return fraction === 0 ? salaryCap : salaryCap * (1 - fraction);
};

// A deal can only move as far as the nearer league bound allows, on both sides. The limit is the same for a longer and a shorter deal, so a shift and its mirror image add up to zero for every demand, and the league mean of contract years stays where it was whatever mix of lengths players ask for. Limiting each side by its own room would not do that, because the long end is where the bound binds most.
const headroom = (exp: number, bounds: { min: number; max: number }) =>
	Math.max(0, Math.min(exp - bounds.min, bounds.max - exp));

// Seasons a GM will stretch a deal to for a player of this age. The shift reaches a year and a half, and without this a win-now GM hands five seasons to the 31 year olds he favors.
const MAX_YEARS_BY_AGE: readonly (readonly [number, number])[] = [
	[33, 1],
	[31, 2],
	[30, 3],
	[29, 4],
];

export const maxYearsForAge = (age: number): number =>
	MAX_YEARS_BY_AGE.find(([minAge]) => age >= minAge)?.[1] ?? Infinity;

// age is the player's age in the first season of the deal, and start is that season
export type AgeGuard = { age: number; start: number };

// A longer deal stops at the limit for the player's age, but never below what he asked for
const guardedExp = (exp: number, asked: number, guard: AgeGuard | undefined) =>
	guard === undefined || exp <= asked
		? exp
		: Math.max(
				asked,
				Math.min(exp, guard.start + maxYearsForAge(guard.age) - 1),
			);

export const withTraitYears = <T extends { exp: number }>(
	demand: T,
	pid: number,
	team: TeamTraits | undefined,
	bounds: { min: number; max: number },
	guard?: AgeGuard,
): T => {
	const shift = team?.knobs.contractYearsShift ?? 0;
	if (shift === 0) {
		return demand;
	}
	const room = headroom(demand.exp, bounds);
	const years = Math.floor(clamp(shift, -room, room) + ditherOf(pid));
	const exp = clamp(demand.exp + years, bounds.min, bounds.max);
	return {
		...demand,
		exp: guardedExp(exp, demand.exp, guard),
	};
};

export const applyIfPositive = (x: number, m: number): number =>
	m === 1 || x <= 0 ? x : x * m;

export const ageFactor = (
	logStep: number,
	age: number,
	refAge: number,
): number => (logStep === 0 ? 1 : Math.exp(logStep * (age - refAge)));
