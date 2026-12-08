import type { TeamNum } from "@fne/football";

export const YARD = 10;
export const ENDZONE = 10 * YARD;
export const WIDTH = 120 * YARD;
export const HEIGHT = 533;
export const APRON = 26;
export const FIELD_YARDS = 100;
const BACK_LINE = 9.5;

export const attacksRight = (t: TeamNum) => t === 1;

// Yards are measured from the offense's own goal line and may run into either end zone
export const xAt = (t: TeamNum, yards: number) => {
	const clamped = Math.min(
		FIELD_YARDS + BACK_LINE,
		Math.max(-BACK_LINE, yards),
	);
	return attacksRight(t)
		? ENDZONE + clamped * YARD
		: WIDTH - ENDZONE - clamped * YARD;
};

export const yAt = (t: TeamNum, fromLeft: number) =>
	(attacksRight(t) ? fromLeft : 1 - fromLeft) * HEIGHT;
