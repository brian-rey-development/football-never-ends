import type { PlayerRatings } from "../types.ts";
import type { ScoutingPlayer } from "./types.ts";

// The age a player's ratings are those of. A prospect of a later draft class has the ratings of the age he will be drafted at, so that is the age a league's players are counted at.
export const getPriorAge = (
	p: Pick<ScoutingPlayer, "born" | "draft">,
	row: Pick<PlayerRatings, "season">,
	currentSeason: number,
) => (p.draft.year > currentSeason ? p.draft.year : row.season) - p.born.year;
