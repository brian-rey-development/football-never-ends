// The phase after which a season's games are all played. It is PHASE.PLAYOFFS in the app, the one place that names the league's phases.
export const PLAYOFFS_PHASE = 3;

// What an estimate reads of the league it is made in, which the package is handed because it never reads the app's state. A caller may pass an object whose fields are getters over live state, so nothing is copied per lookup.
export type ScoutingWorld = {
	readonly lid: number;
	readonly season: number;
	readonly phase: number;
	readonly startingSeason: number;
	readonly numGames: number;

	// The seed of every draw of scouting error in the league
	readonly scoutingSeed: number;
	readonly userTids: readonly number[];

	// Whether the user is making decisions for the team right now, rather than the AI, which runs every team during auto play and in spectator mode
	readonly userControlsTeam: (tid: number) => boolean;
};
