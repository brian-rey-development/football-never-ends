import {
	earnings,
	gamesInjured,
	gamesNoPlayoffs,
	oldest,
	oldestFormerPlayers,
	oneTeam,
	retiredJerseyNumbers,
	teams,
	traded,
	worstInjuries,
} from "./careerSpecs.ts";
import { atPick, busts, rookies, steals } from "./draftSpecs.ts";
import { goat, goatSeason } from "./goatSpecs.ts";
import {
	college,
	country,
	hallOfGood,
	jerseyNumber,
	noMvp,
	noRing,
} from "./peopleSpecs.ts";
import { mvps, peaks, progs, progsCareer } from "./ratingSpecs.ts";
import type { SpecBuilder } from "./types.ts";

const BUILDERS = new Map<string, SpecBuilder>([
	["at_pick", atPick],
	["games_injured", gamesInjured],
	["games_no_playoffs", gamesNoPlayoffs],
	["goat", goat],
	["goat_season", goatSeason],
	["teams", teams],
	["oldest_former_players", oldestFormerPlayers],
	["no_ring", noRing],
	["no_mvp", noMvp],
	["progs", progs],
	["progs_career", progsCareer],
	["busts", busts],
	["steals", steals],
	["earnings", earnings],
	["hall_of_good", hallOfGood],
	["traded", traded],
	["one_team", oneTeam],
	["oldest", oldest],
	["oldest_peaks", () => peaks(true)],
	["youngest_peaks", () => peaks(false)],
	["oldest_mvp", () => mvps(true)],
	["youngest_mvp", () => mvps(false)],
	["worst_injuries", worstInjuries],
	["jersey_number", jerseyNumber],
	["country", country],
	["college", college],
	["rookies", rookies],
	["retired_jersey_numbers", retiredJerseyNumbers],
]);

export const buildSpec = (type: string, arg: string | undefined) => {
	const build = BUILDERS.get(type);
	if (!build) {
		throw new Error(`Unknown type "${type}"`);
	}
	return build(arg);
};
