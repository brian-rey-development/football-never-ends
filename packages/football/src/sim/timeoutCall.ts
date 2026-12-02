import { TIMEOUT_RATES } from "../generated/clockFit.ts";
import { strategyScale } from "./fourthDownRules.ts";
import {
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

export type TimeoutChoice = {
	situation: TimeoutSituation;
	left: Record<TimeoutRole, number>;
	clockClass: TimeoutClockClass;
	draw: number;
};

// The offense and the defense share one draw, so at most one of them calls a timeout after a snap
export const chooseTimeout = ({
	situation,
	left,
	clockClass,
	draw,
}: TimeoutChoice): TimeoutRole | undefined => {
	const chance = (role: TimeoutRole) =>
		left[role] > NO_TIMEOUT_LEFT
			? timeoutRate(situation, role, clockClass, left[role])
			: 0;
	const offense = chance("offense");
	if (draw < offense) {
		return "offense";
	}
	return draw < Math.min(1, offense + chance("defense"))
		? "defense"
		: undefined;
};
