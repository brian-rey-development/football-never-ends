import { defaultGameAttributes } from "../../../../common/defaultGameAttributes.ts";
import { GameSim } from "@fne/football/sim";
import { gameSimSettings } from "../../game/gameSimSettings.ts";
import type { TeamGameSim } from "@fne/football/sim";
import { resetEngineTeam } from "./engineTeam.ts";
import { makeSeededRandom } from "@fne/kernel";
import { type GameResult, resultOf } from "@fne/college";
import { PHASE } from "../../../../common/constants.ts";
import type { LeagueOverrides } from "../../game/gameSimSettings.ts";
import { COLLEGE_SETTINGS } from "./settings.ts";

const HOME_FACTOR = 1;
const INJURY_RATE = defaultGameAttributes.injuryRate;

export type GameOptions = { neutralSite?: boolean };

// College football plays under its own rules in a regular season week, whatever phase the pro league is in
const collegeOverrides = (season: number): LeagueOverrides => ({
	...(COLLEGE_SETTINGS as LeagueOverrides),
	season,
	phase: PHASE.REGULAR_SEASON,
});

const simulate = (
	home: TeamGameSim,
	away: TeamGameSim,
	season: number,
	seed: number,
	options: GameOptions,
) =>
	new GameSim({
		gid: seed,
		teams: [home, away],
		doPlayByPlay: false,
		homeCourtFactor: HOME_FACTOR,
		neutralSite: options.neutralSite ?? false,
		allStarGame: false,
		baseInjuryRate: INJURY_RATE,
		settings: gameSimSettings(collegeOverrides(season)),
		rng: makeSeededRandom(seed),
	}).run();

// One game on its own seeded stream and under the college configuration. Both teams are ready for their next game when it returns.
export const playGame = (
	home: TeamGameSim,
	away: TeamGameSim,
	season: number,
	seed: number,
	options: GameOptions = {},
): GameResult => {
	try {
		simulate(home, away, season, seed, options);
		return resultOf(home, away);
	} finally {
		resetEngineTeam(home);
		resetEngineTeam(away);
	}
};
