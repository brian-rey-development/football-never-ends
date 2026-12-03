import { getError, getRowKey } from "@fne/football/scouting";

type KeyedPlayer = Parameters<typeof getError>[0];

// The error of a unit-variance estimate, a standard normal
export const getZ = (
	p: KeyedPlayer,
	perspectiveTid: number,
	ratingKey: string,
	season: number,
	seed: number,
) => getError(p, perspectiveTid, ratingKey, getRowKey({ season }), seed, 1);
