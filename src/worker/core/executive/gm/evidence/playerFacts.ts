import type { Player } from "../../../../../common/types/player.ts";

// The public facts the evidence and transaction lists read about a player, kept in place of the whole player so a long history stays small in memory
export type PlayerFacts = Pick<Player, "pid" | "firstName" | "lastName"> & {
	born: Pick<Player["born"], "year">;
	draft: Pick<Player["draft"], "round" | "pick">;
	ratings: Pick<Player["ratings"][number], "season" | "pos">[];
};

export const toPlayerFacts = (p: Player): PlayerFacts => ({
	pid: p.pid,
	firstName: p.firstName,
	lastName: p.lastName,
	born: { year: p.born.year },
	draft: { round: p.draft.round, pick: p.draft.pick },
	ratings: p.ratings.map(({ season, pos }) => ({ season, pos })),
});
