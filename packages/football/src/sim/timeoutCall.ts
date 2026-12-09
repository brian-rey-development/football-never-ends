import { EARLY_TIMEOUT_SPREAD, TIMEOUT_RATES } from "../generated/clockFit.ts";
import { strategyScale } from "./fourthDownRules.ts";
import {
	isEarlyTimeoutPeriod,
	timeoutCell,
	timeoutIndex,
	type TimeoutClockClass,
	type TimeoutRole,
	type TimeoutSituation,
} from "./clockRules.ts";

const NO_TIMEOUT_LEFT = 0;

// The fitted rate is a chance per snap at the NFL's 15 minute quarters, so a shorter quarter has fewer snaps to spend a half's timeouts on and each snap gets a larger share of the chance
export const timeoutRate = (
	situation: TimeoutSituation,
	role: TimeoutRole,
	clockClass: TimeoutClockClass,
	left: number,
) => {
	const index = timeoutIndex(timeoutCell(situation, role, clockClass, left));
	const rate = TIMEOUT_RATES[index];
	if (rate === undefined) {
		throw new Error(`No timeout rate at index ${index}`);
	}
	return Math.min(1, rate / strategyScale(situation.quarterMinutes));
};

// A good coach keeps the timeouts of the early quarters for the end of the half, and the floor keeps a very good one's chance from going negative
const managementFactor = (situation: TimeoutSituation, skill = 0) =>
	skill && isEarlyTimeoutPeriod(situation)
		? Math.max(0, 1 - EARLY_TIMEOUT_SPREAD * skill)
		: 1;

export type TimeoutChoice = {
	situation: TimeoutSituation;
	left: Record<TimeoutRole, number>;
	clockClass: TimeoutClockClass;
	draw: number;
	// Each side's head coach's game management, in standard deviations from the norm
	management?: Partial<Record<TimeoutRole, number>>;
};

const timeoutChance = (
	{ situation, left, clockClass, management }: TimeoutChoice,
	role: TimeoutRole,
) =>
	left[role] > NO_TIMEOUT_LEFT
		? Math.min(
				1,
				timeoutRate(situation, role, clockClass, left[role]) *
					managementFactor(situation, management?.[role]),
			)
		: 0;

// The offense and the defense share one draw, so at most one of them calls a timeout after a snap
export const chooseTimeout = (
	choice: TimeoutChoice,
): TimeoutRole | undefined => {
	const offense = timeoutChance(choice, "offense");
	if (choice.draw < offense) {
		return "offense";
	}
	return choice.draw < Math.min(1, offense + timeoutChance(choice, "defense"))
		? "defense"
		: undefined;
};
