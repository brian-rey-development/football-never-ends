import { logistic } from "@fne/kernel";
import { runClassShares } from "./runModel.ts";

export type Front = "heavy" | "base" | "light";

// Set by hand, see tuning.ts: nflverse play-by-play has no count of defenders in the box to place the cut between fronts
export const FRONT_THRESHOLD = 1;

const FRONTS = ["heavy", "base", "light"] as const;
const FRONT_SIGN: Record<Front, number> = { heavy: -1, base: 0, light: 1 };

// spread is the run skill a light front adds to a carry and a heavy one takes away
export const frontRunShift = (front: Front, spread: number) =>
	spread * FRONT_SIGN[front];

// The front is an ordered choice on a logistic latent around the center: light past the threshold, heavy below its negative
export const frontShares = (center: number) => {
	const light = logistic(center - FRONT_THRESHOLD);
	const heavy = logistic(-center - FRONT_THRESHOLD);
	return { light, heavy, base: 1 - light - heavy };
};

export const meanFrontShift = (center: number, spread: number) => {
	const { light, heavy } = frontShares(center);
	return spread * (light - heavy);
};

// The stuffed, normal and breakaway shares of a carry of the given skill against the mix of fronts around the center. The run classes are convex in the skill, so the mix spreads carries into both ends and its shares are not those of its mean shift
export const frontRunShares = (
	center: number,
	skill: number,
	spread: number,
) => {
	const shares = frontShares(center);
	const mixed = { stuffed: 0, normal: 0, breakaway: 0 };
	for (const front of FRONTS) {
		const run = runClassShares(skill + frontRunShift(front, spread));
		mixed.stuffed += shares[front] * run.stuffed;
		mixed.normal += shares[front] * run.normal;
		mixed.breakaway += shares[front] * run.breakaway;
	}
	return mixed;
};
