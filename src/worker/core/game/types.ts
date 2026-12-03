import type { GameSim, PlayerGameSim, TeamGameSim } from "@fne/football/sim";

// What GameSim adds itself (newInjury, injuryRate) is not here yet
export type LoadedPlayer = Omit<PlayerGameSim, "newInjury" | "injuryRate"> &
	Partial<Pick<PlayerGameSim, "newInjury" | "injuryRate">> & {
		pid: number;
		jerseyNumber: string | undefined;
	};

// Depth is still pids (or undefined) here, getGameResult swaps in the players
export type LoadedTeam = Omit<TeamGameSim, "depth" | "player"> & {
	player: LoadedPlayer[];
	depth: unknown;
	won: number;
	lost: number;
	tied: number | undefined;
	otl: number | undefined;
	cid: number;
	did: number;
	synergy: { off: number; def: number; reb: number };
	ovr: number;
};

// GameSim plays the player objects loadTeams built, so they carry the app fields next to what the sim reads
export type GamePlayer = PlayerGameSim & {
	pid: number;
	jerseyNumber: string | undefined;
	injury: PlayerGameSim["injury"] & { newThisGame?: boolean };
	injuryAtStart?: { type: string; gamesRemaining: number };
};

export type GameResultTeam = Omit<LoadedTeam, "player" | "depth"> & {
	player: GamePlayer[];
	depth: TeamGameSim["depth"];
	playerFeat?: boolean;
};

export type GameResults = Omit<ReturnType<GameSim["run"]>, "team"> & {
	team: [GameResultTeam, GameResultTeam];
	// Set by a forced game, the number of tries it took
	forceWin?: number;
};
