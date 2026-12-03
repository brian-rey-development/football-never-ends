import { boxMullerWith, clamp01 } from "@fne/kernel";
import { readingRng } from "../rng.ts";

// How far off the public reading of a person with no record can be, one standard deviation on the 0 to 1 scale. About half a star on a five star scale spread over the league.
export const READ_SD = 0.12;
const STAR_LEVELS = 5;

// The error is drawn once per person and key and only scaled afterwards, so a reading never jumps around between looks and only moves toward the truth as seasons add up
export const publicEstimate = (
	value: number,
	seed: number,
	eid: number,
	key: string,
	seasonsObserved: number,
) => {
	const rng = readingRng(seed, eid, key);
	const sd = READ_SD / Math.sqrt(1 + Math.max(0, seasonsObserved));
	return clamp01(boxMullerWith(rng, value, sd));
};

// 1 is the best estimate of the peers, and equal estimates share a rank
export const rankOf = (estimate: number, peers: readonly number[]) =>
	1 + peers.filter((peer) => peer > estimate).length;

// Quintiles of the league by rank, so the best fifth of the peers get five stars
export const starsOf = (estimate: number, peers: readonly number[]) => {
	const rank = rankOf(estimate, peers);
	const size = Math.max(peers.length, rank);
	return Math.min(
		STAR_LEVELS,
		Math.max(1, STAR_LEVELS - Math.floor(((rank - 1) * STAR_LEVELS) / size)),
	);
};
