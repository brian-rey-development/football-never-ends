import { PHASE } from "../../../common/constants.ts";
import { GameSim } from "@fne/football/sim";
import type { TeamGameSim } from "@fne/football/sim";
import getDepthPlayers from "../team/getDepthPlayers.ts";
import type { LoadedTeam } from "./types.ts";
import type { Team } from "../../../common/types/team.ts";
import g from "../../util/g.ts";
import { isAllStarGame } from "@fne/football";
import { gameSimSettings } from "./gameSimSettings.ts";
import type { GameResults } from "./types.ts";
import { gameRng } from "./gameRng.ts";

type GetGameResultArgs = {
	gid: number;
	day: number | undefined;
	teams: [LoadedTeam, LoadedTeam];
	doPlayByPlay?: boolean;
	homeCourtFactor?: number;
	neutralSite?: boolean;
	attempt?: number;
};

// Fewer injuries in All-Star Game, and no injuries in playoffs All-Star Game
const getBaseInjuryRate = (allStarGame: boolean) => {
	if (!allStarGame) {
		return g.get("injuryRate");
	}
	if (g.get("phase") === PHASE.PLAYOFFS) {
		return 0;
	}
	return g.get("injuryRate") / 4;
};

// Swaps the pid depth chart for the team's player objects, so the sim sees one object per player
export const toGameSimTeam = (t: LoadedTeam): TeamGameSim => {
	if (t.depth !== undefined) {
		t.depth = getDepthPlayers(t.depth as Team["depth"], t.player);
	}
	return t as TeamGameSim;
};

// GameSim plays and hands back the team objects loadTeams built, which carry the app fields of GameResults
export const runGameSim = (sim: GameSim) => sim.run() as GameResults;

// Simulates one game, with the same settings as a real game in the league
export const getGameResult = (args: GetGameResultArgs) => {
	// Depth charts are built here, after the deepCopy of a forced game, so depth and roster hold the same player objects
	const teams = args.teams.map(toGameSimTeam) as [TeamGameSim, TeamGameSim];
	const allStarGame = isAllStarGame(teams[0].id, teams[1].id);
	const sim = new GameSim({
		gid: args.gid,
		day: args.day,
		teams,
		doPlayByPlay: args.doPlayByPlay ?? false,
		homeCourtFactor: args.homeCourtFactor ?? 1,
		neutralSite: (args.neutralSite ?? false) || allStarGame,
		allStarGame,
		baseInjuryRate: getBaseInjuryRate(allStarGame),
		settings: gameSimSettings(),
		rng: gameRng(args.gid, args.attempt),
	});
	return runGameSim(sim);
};
