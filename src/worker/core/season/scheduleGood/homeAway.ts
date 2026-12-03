import helpers from "../../../util/helpers.ts";
import { shuffle } from "../../../../common/random.ts";
import { getLevelByTid } from "./eitherGames.ts";
import type { Attempt, FinalizeContext, ScheduleCounts } from "./state.ts";
import type { Level, Matchup } from "./types.ts";

type HomeAwayState = {
	// Not mutated while assigning, unlike scheduleCounts2
	scheduleCounts: ScheduleCounts;
	scheduleCounts2: ScheduleCounts;
	tidsDone: Matchup[]; // tid_home, tid_away
	tidsDoneIndexesByLevel: Record<Level, Record<number, number[]>>;
};

// This can differ even for teams in the same division, because if numGamesLevel*numTeams is odd, somebody gets an extra game at some other level
const maxHomeOrAway = (
	{ scheduleCounts }: HomeAwayState,
	tid: number,
	level: Level,
) => {
	// Use scheduleCounts rather than scheduleCounts2 because scheduleCounts2 gets mutated in the tidsEither for loop and is inconsistent when this is called (game removed from either before placed in home/away)
	const numGamesAtLevel =
		scheduleCounts[tid]![level].away +
		scheduleCounts[tid]![level].home +
		scheduleCounts[tid]![level].either;

	// If it's an odd number of games, round up to allow extra home/away game
	return Math.ceil(numGamesAtLevel / 2);
};

// Should we first try making tid0 or tid1 home? Whichever has someone closest to the cutoff
const getHomeMinCutoffDiffs = (
	state: HomeAwayState,
	tid0: number,
	tid1: number,
	level: Level,
) => {
	const cutoffDiff = (tid: number, homeAway: "home" | "away") =>
		maxHomeOrAway(state, tid, level) -
		state.scheduleCounts2[tid]![level][homeAway];

	return [
		Math.min(cutoffDiff(tid0, "home"), cutoffDiff(tid1, "away")),
		Math.min(cutoffDiff(tid1, "home"), cutoffDiff(tid0, "away")),
	] as const;
};

// Reversing a matchup between the same two teams won't help
const isSamePair = (matchup: Matchup, tid0: number, tid1: number) =>
	(matchup[0] === tid0 && matchup[1] === tid1) ||
	(matchup[1] === tid0 && matchup[0] === tid1);

// Will both teams still be valid if we swap?
const canSwapHomeAway = (
	state: HomeAwayState,
	matchup: Matchup,
	level: Level,
) =>
	maxHomeOrAway(state, matchup[0], level) >
		state.scheduleCounts2[matchup[0]]![level].away &&
	maxHomeOrAway(state, matchup[1], level) >
		state.scheduleCounts2[matchup[1]]![level].home;

const swapHomeAway = (
	counts: ScheduleCounts,
	matchup: Matchup,
	level: Level,
) => {
	const [home, away] = matchup;
	counts[home]![level].home -= 1;
	counts[home]![level].away += 1;
	counts[away]![level].home += 1;
	counts[away]![level].away -= 1;
	matchup.reverse();
};

const findSwappableMatchup = (
	state: HomeAwayState,
	tid0: number,
	tid1: number,
	level: Level,
) => {
	for (const tid of [tid0, tid1]) {
		for (const index of state.tidsDoneIndexesByLevel[level][tid] ?? []) {
			const matchup = state.tidsDone[index]!;
			if (
				!isSamePair(matchup, tid0, tid1) &&
				canSwapHomeAway(state, matchup, level)
			) {
				return matchup;
			}
		}
	}
};

// Try swapping a past matchup, if that is valid
const swapPastMatchup = (
	state: HomeAwayState,
	tid0: number,
	tid1: number,
	level: Level,
) => {
	const matchup = findSwappableMatchup(state, tid0, tid1, level);
	if (!matchup) {
		return false;
	}

	swapHomeAway(state.scheduleCounts2, matchup, level);
	return true;
};

// Track in tidsDoneIndexesByLevel
const trackTidsDone = (
	{ tidsDone, tidsDoneIndexesByLevel }: HomeAwayState,
	tids: number[],
	level: Level,
) => {
	for (const tid of tids) {
		(tidsDoneIndexesByLevel[level][tid] ??= []).push(tidsDone.length - 1);
	}
};

const recordHomeAway = (
	state: HomeAwayState,
	tid0: number,
	tid1: number,
	level: Level,
	homeMinCutoffDiffs: readonly [number, number],
) => {
	if (homeMinCutoffDiffs[0] === 0 && homeMinCutoffDiffs[1] === 0) {
		// This should only happen if one of the teams is already at the limit for both home and away games, which should not happen
		throw new Error("Should never happen");
	}

	const [home, away] =
		homeMinCutoffDiffs[0] > homeMinCutoffDiffs[1] ? [tid0, tid1] : [tid1, tid0];
	state.tidsDone.push([home, away]);
	state.scheduleCounts2[home]![level].home += 1;
	state.scheduleCounts2[away]![level].away += 1;

	trackTidsDone(state, [tid0, tid1], level);
};

// Returns false if this matchup can't be placed, so the home/away assignment needs to be redone
const assignEitherMatchup = (
	context: FinalizeContext,
	state: HomeAwayState,
	tid0: number,
	tid1: number,
) => {
	const level = getLevelByTid(context, tid0, tid1);
	state.scheduleCounts2[tid0]![level].either -= 1;
	state.scheduleCounts2[tid1]![level].either -= 1;
	let homeMinCutoffDiffs = getHomeMinCutoffDiffs(state, tid0, tid1, level);
	if (homeMinCutoffDiffs[0] === 0 && homeMinCutoffDiffs[1] === 0) {
		if (!swapPastMatchup(state, tid0, tid1, level)) {
			return false;
		}
		homeMinCutoffDiffs = getHomeMinCutoffDiffs(state, tid0, tid1, level);
	}

	recordHomeAway(state, tid0, tid1, level, homeMinCutoffDiffs);
	return true;
};

const initHomeAwayState = (scheduleCounts: ScheduleCounts): HomeAwayState => ({
	scheduleCounts,
	scheduleCounts2: helpers.deepCopy(scheduleCounts),
	tidsDone: [],
	tidsDoneIndexesByLevel: { div: {}, conf: {}, other: {} },
});

// Assign all the "either" games to home/away, while balancing home/away within div/conf/other. Returns undefined if it failed.
export const tryAssignEitherGames = (
	context: FinalizeContext,
	{ tidsEither, scheduleCounts }: Attempt,
) => {
	const state = initHomeAwayState(scheduleCounts);

	const shuffledTidsEither = [...tidsEither.values()];
	shuffle(shuffledTidsEither);

	for (const [tid0, tid1] of shuffledTidsEither) {
		if (!assignEitherMatchup(context, state, tid0, tid1)) {
			return;
		}
	}

	return state.tidsDone;
};
