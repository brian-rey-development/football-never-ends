import type { TeamNum } from "@fne/football";
import { assertDefined } from "../../../common/utils.ts";
import type { SportState } from "./types.ts";

// Function rather than a constant so every game gets its own copy
export const getDefaultSportState = (): SportState => ({
	awaitingAfterTouchdown: false,
	awaitingKickoff: true,
	awaitingShootout: false,
	t: 0,
	scrimmage: 0,
	toGo: 0,
	plays: [],
	text: "",
	newPeriodText: undefined,
});

export const getCurrentPlay = (sportState: SportState) => {
	const play = sportState.plays.at(-1);
	assertDefined(play);
	return play;
};

export const addPlay = (
	sportState: SportState,
	{
		down,
		toGo,
		scrimmage,
		intendedPossessionChange,
		subPlay,
		t,
	}: {
		down: number;
		toGo: number;
		scrimmage: number;
		intendedPossessionChange: boolean;
		subPlay: boolean;
		t: TeamNum | undefined;
	},
) => {
	assertDefined(t);
	sportState.plays.push({
		t,
		down,
		toGo,
		scrimmage,
		yards: 0,
		texts: [],
		scoreInfo: undefined,
		intendedPossessionChange,
		turnover: false,
		flags: [],
		countsTowardsNumPlays: false,
		countsTowardsYards: false,
		tagOverride: undefined,
		subPlay,
		penaltyYards: 0,
	});
};
