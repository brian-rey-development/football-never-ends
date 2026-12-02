import type { PlayerRatings } from "../types.ts";
import { getOvrSd, getPotPrior, type OvrNoise } from "./ovr.ts";
import { getPlayerPrior, type Prior } from "./prior.ts";
import { getPotSdAboveFloor, getPotVariance } from "./pot.ts";
import { boundRating } from "./ratings.ts";
import { getKeep, getPosteriorSd, shrinkToward } from "./shrink.ts";
import type { ScoutingPlayer } from "./types.ts";

// What a team believes of a player's ovr and potential once its reading is brought back toward what is known of players like him. The shifts are how far the reading of the player's own position moved, which the readings at the other positions move by as well.
export type Posterior = {
	ovr: number;
	ovrSd: number;
	ovrShift: number;
	pot: number;
	potSd: number | undefined;
	potShift: number;
};

type Shrunk = { target: number; sd: number; shift: number };

const shrink = (
	reading: number,
	prior: Prior,
	noiseVariance: number,
): Shrunk => {
	const keep = getKeep(prior, noiseVariance);
	const target = shrinkToward(reading, prior, keep);
	return {
		target,
		sd: getPosteriorSd(noiseVariance, keep),
		shift: target - reading,
	};
};

const getVisiblePot = (
	prior: Prior,
	row: PlayerRatings,
	noise: OvrNoise,
	potError: number,
	ovr: Shrunk & { value: number },
) => {
	const variance = getPotVariance(noise.variance);
	const pot = shrink(row.pot + potError, prior, variance);
	const value = boundRating(Math.max(ovr.value, pot.target));
	return {
		pot: value,
		potSd: getPotSdAboveFloor(pot.sd, ovr.sd, value - ovr.value),
		potShift: pot.shift,
	};
};

export const getPosterior = (
	p: ScoutingPlayer,
	row: PlayerRatings,
	rawOvr: number,
	noise: OvrNoise,
	pot: { visible: boolean; error: number },
	currentSeason: number,
): Posterior => {
	const prior = getPlayerPrior(p, row, currentSeason);
	const ovrSd = getOvrSd(noise);
	const shrunk = shrink(rawOvr, prior.ovr, ovrSd ** 2);
	const ovr = { ...shrunk, value: boundRating(shrunk.target) };
	const base = { ovr: ovr.value, ovrSd: shrunk.sd, ovrShift: shrunk.shift };
	if (!pot.visible) {
		return {
			...base,
			pot: getPotPrior(p, row, ovr.value, currentSeason),
			potSd: undefined,
			potShift: 0,
		};
	}
	return {
		...base,
		...getVisiblePot(prior.pot, row, noise, pot.error, ovr),
	};
};
