import type { Prior } from "./prior.ts";

// How much of a reading is the player and how much is the error of the reading, as the share of the variance of the players it could have been of that the error does not make up. A reading with no error is all of it.
export const getKeep = (prior: Prior, noiseVariance: number) =>
	prior.sd ** 2 / (prior.sd ** 2 + noiseVariance);

// The mean of what the player can be, given a reading that is the truth plus an error that is not related to it. The estimates that read highest are mostly the ones the error pushed there, so the reading is brought back toward the mean of the players by the share of it that is error.
export const shrinkToward = (reading: number, prior: Prior, keep: number) =>
	prior.mean + keep * (reading - prior.mean);

// What is left unknown after the shrinking, which is the keep share of the error's variance
export const getPosteriorSd = (noiseVariance: number, keep: number) =>
	Math.sqrt(keep * noiseVariance);
