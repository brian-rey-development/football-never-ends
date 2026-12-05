import { deriveSeed } from "@fne/kernel";
import { GAMES_PER_BLOCK, TEAMS_PER_GAME } from "../constants.ts";

export const LEAGUE_TEAMS = 32;
export const POD_TEAMS = 4;
export const BLOCKS_PER_SLICE = 3;
export const PODS_PER_LEAGUE = LEAGUE_TEAMS / POD_TEAMS;
export const GAMES_PER_SLICE =
	(GAMES_PER_BLOCK * BLOCKS_PER_SLICE * POD_TEAMS) / TEAMS_PER_GAME;

export type SliceSpec = {
	index: number;
	rosterSet: number;
	podTids: readonly number[];
	games: number;
	seed: number;
};

export type PlanOptions = {
	games: number;
	seed: number;
	gamesPerSlice?: number;
};

const podTids = (pod: number) =>
	Array.from({ length: POD_TEAMS }, (_, i) => pod * POD_TEAMS + i);

export const rosterSeed = (seed: number, rosterSet: number) =>
	deriveSeed(seed, "rosters", rosterSet);

export const rosterSetsFor = (slices: readonly SliceSpec[]) =>
	[...new Set(slices.map((s) => s.rosterSet))].sort((a, b) => a - b);

// A slice is a pod of four teams playing among themselves from one cached league, so a slice depends only on its index and the seed, never on which worker plays it or on the slices around it
export const planSlices = ({
	games,
	seed,
	gamesPerSlice = GAMES_PER_SLICE,
}: PlanOptions): SliceSpec[] => {
	if (!Number.isInteger(games) || games <= 0) {
		throw new Error(`games must be a positive integer, got ${games}`);
	}
	const count = Math.ceil(games / gamesPerSlice);
	return Array.from({ length: count }, (_, index) => ({
		index,
		rosterSet: Math.floor(index / PODS_PER_LEAGUE),
		podTids: podTids(index % PODS_PER_LEAGUE),
		games: Math.min(gamesPerSlice, games - index * gamesPerSlice),
		seed: deriveSeed(seed, "slice", index),
	}));
};
