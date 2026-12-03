import { copy, fill } from "../../copy.ts";

// One wording per empty state, so the same situation reads the same on every page. No trailing periods
export const EMPTY = {
	gamesYet: copy.ds.empty.gamesYet,
	players: copy.ds.empty.players,
	seasonsYet: copy.ds.empty.seasonsYet,
	nothingYet: copy.ds.empty.nothingYet,
	filtered: (noun: string) => fill(copy.ds.empty.filtered, { noun }),
} as const;
