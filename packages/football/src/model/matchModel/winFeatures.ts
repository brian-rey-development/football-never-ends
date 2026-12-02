import { clamp } from "@fne/kernel";

export const REGULATION_SECONDS = 3600;
const HALF_SECONDS = REGULATION_SECONDS / 2;
// Keeps the lead scaling finite when the clock reaches zero, where a lead of a score decides the game anyway
const TIME_FLOOR = 0.01;
// How fast the end-of-half timeout term fades, about 0.2 at two minutes left in a half and almost nothing past five
const END_OF_HALF_DECAY = 20;
const MAX_TIMEOUTS = 3;
// Points of margin over which the value of the trailing team's timeouts fades, since a team far behind does not need the clock
const TIMEOUT_MARGIN_SCALE = 8;
// Expected points saturate smoothly toward this, because the points above a field goal come from touchdown chances that decide less of a game than their size suggests. Without it a team with seconds left in a half and the ball at the goal line is valued about 6 points of win probability apart from the same team after it kicks the field goal
const EP_SATURATION = 6;

export const WIN_FEATURE_COUNT = 5;

export type WinFeatureInput = {
	scoreDiff: number;
	secondsLeft: number;
	ep: number;
	timeoutsOffense: number;
	timeoutsDefense: number;
	spread: number;
};

// A game clock of exactly 1800 is read as the start of the second half, so a play at the very end of the first half has a few seconds more than 1800
export const halfSecondsLeft = (secondsLeft: number): number =>
	secondsLeft > HALF_SECONDS ? secondsLeft - HALF_SECONDS : secondsLeft;

export const saturate = (ep: number) =>
	EP_SATURATION * Math.tanh(ep / EP_SATURATION);

const endOfHalf = (secondsLeft: number) =>
	Math.exp((-END_OF_HALF_DECAY * halfSecondsLeft(secondsLeft)) / HALF_SECONDS);

// The timeouts of the team that is behind, signed for the offense, because only a team that needs to stop the clock gains from them
const trailingTimeouts = (input: WinFeatureInput) => {
	if (input.scoreDiff < 0) {
		return clamp(input.timeoutsOffense, 0, MAX_TIMEOUTS);
	}
	return input.scoreDiff > 0
		? -clamp(input.timeoutsDefense, 0, MAX_TIMEOUTS)
		: 0;
};

// Intercept, the lead plus the expected points of the drive in progress over the root of the time left, the spread fading with the time left (linearly and squared, so it fades faster than the clock), and the timeouts of the trailing team, which matter only as a half runs out and a game stays close. The expected points already carry the clock, so they get no end-of-half term of their own
export const winFeatures = (input: WinFeatureInput): number[] => {
	const share =
		clamp(input.secondsLeft, 0, REGULATION_SECONDS) / REGULATION_SECONDS;
	const late = endOfHalf(input.secondsLeft);
	return [
		1,
		(input.scoreDiff + saturate(input.ep)) / Math.sqrt(share + TIME_FLOOR),
		input.spread * share,
		input.spread * share ** 2,
		trailingTimeouts(input) *
			late *
			Math.exp(-Math.abs(input.scoreDiff) / TIMEOUT_MARGIN_SCALE),
	];
};
