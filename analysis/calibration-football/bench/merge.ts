import type { SliceResult } from "./protocol.ts";

export const emptyResult = (): SliceResult => ({
	plays: [],
	fourthDowns: [],
	games: [],
	rosterGames: [],
	ratings: new Map(),
	nullifiedSnaps: 0,
	twoPoints: [],
	snapLog: [],
	gameIds: [],
});

// Every slice keys its plays, teams and players by its own index, so merging is a concatenation, and the order of the slices is the only order the result has
export const mergeSlices = (slices: readonly SliceResult[]): SliceResult => {
	const merged = emptyResult();
	for (const slice of slices) {
		merged.plays.push(...slice.plays);
		merged.fourthDowns.push(...slice.fourthDowns);
		merged.games.push(...slice.games);
		merged.rosterGames.push(...slice.rosterGames);
		merged.twoPoints.push(...slice.twoPoints);
		merged.snapLog.push(...slice.snapLog);
		merged.gameIds.push(...slice.gameIds);
		merged.nullifiedSnaps += slice.nullifiedSnaps;
		for (const [key, value] of slice.ratings) {
			merged.ratings.set(key, value);
		}
	}
	return merged;
};
