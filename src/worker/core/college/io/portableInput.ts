import type { Player } from "../../../../common/types/player.ts";
import { last } from "@fne/kernel";
import type { SeasonInput } from "@fne/college";

export const jerseyOf = (p: Player) =>
	p.stats.length > 0 ? p.stats.at(-1)!.jerseyNumber : p.jerseyNumber;

// Everything a season reads of a player and nothing else: who he is, his current ratings, his health and his place in a program. A season played from these rows is compared with one played from the full rows in the tests, which is what allows the cast.
const slimPlayer = (p: Player): Player => {
	const { ctid, intakeSeason, seasonsPlayed, redshirted } = p.collegeCareer!;
	return {
		pid: p.pid,
		firstName: p.firstName,
		lastName: p.lastName,
		born: p.born,
		injury: p.injury,
		valueNoPot: p.valueNoPot,
		jerseyNumber: jerseyOf(p),
		stats: [],
		ratings: [last(p.ratings)],
		collegeCareer: { ctid, intakeSeason, seasonsPlayed, redshirted },
	} as unknown as Player;
};

// A season input small enough to send to another worker, a tenth or so of the rows it was read from
export const slimInput = (input: SeasonInput<Player>): SeasonInput<Player> => ({
	...input,
	players: input.players.map(slimPlayer),
});
