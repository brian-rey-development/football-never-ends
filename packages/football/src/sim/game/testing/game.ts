import { GameSim, type PlayObserver } from "../GameSim.ts";
import type { GameRules } from "../host.ts";
import type { GameSimSettings } from "../settings.ts";
import { makeTeams, TEST_SETTINGS } from "./fixtures.ts";

export type TestGameOptions = {
	settings?: Partial<GameSimSettings>;
	rules?: Partial<GameRules>;
	onPlay?: PlayObserver;
	doPlayByPlay?: boolean;
};

// A game between two plain fixture teams. Tests swap Math.random after building one, so the stream is looked up at each draw
export const makeGame = ({
	settings,
	rules,
	onPlay,
	doPlayByPlay = false,
}: TestGameOptions = {}) =>
	new GameSim({
		gid: 0,
		teams: makeTeams(),
		doPlayByPlay,
		homeCourtFactor: 1,
		neutralSite: false,
		allStarGame: false,
		baseInjuryRate: 0,
		settings: { ...TEST_SETTINGS, ...settings },
		rules,
		onPlay,
		rng: () => Math.random(),
	});
// A game in the late part of a half or the game, with the two-minute warning already past, the clock running and no penalties or fumbles
