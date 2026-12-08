import { randIntWith } from "@fne/kernel";
import {
	hasRoomToKneel,
	kneelsToRunOutClock,
	timeoutsCountedOn,
} from "../kneelRules.ts";
import type { GameSimHost, RulesHost } from "./host.ts";

export type GoDownHost = Pick<
	GameSimHost,
	| "clockState"
	| "currentPlay"
	| "field"
	| "settings"
	| "rng"
	| "team"
	| "twoPointConversionTeam"
> &
	RulesHost<"probForgetToGoDown">;

// A ball carrier will go down short of the goal line rather than score a TD to keep the ball and kneel out the clock, if the opponent would still be within 2 max scores (8 points each) after the TD. Any bigger lead and the risk of a comeback is negligible, so it's more realistic to just score
const GO_DOWN_MAX_LEAD_AFTER_TD = 16;

// A ball carrier going down to kneel out the clock will still advance the ball at least this far, to have plenty of room to kneel
const GO_DOWN_MIN_SCRIMMAGE = 20;

// How far past the first down line he goes before he slides, a choice of the game's and not an NFL measurement
export const GO_DOWN_PAST_FIRST_DOWN = { min: 3, max: 6 } as const;

// Number of kneels needed to run out the clock, or undefined if it can't be done
export const getNumKneelsToRunOutClock = (
	sim: GoDownHost,
	{
		nextDown,
		numTimeouts,
	}: {
		nextDown?: number;
		numTimeouts: number;
	},
) => {
	return kneelsToRunOutClock({
		minutesLeft: sim.clockState.clock,
		down: nextDown ?? sim.field.down,
		numTimeouts,
	});
};

// The gain at which a carrier goes down, for a resolver that has to act it out
export const goDownGain = (sim: GoDownHost) => {
	const spot = getScrimmageToGoDown(sim);
	return spot === undefined
		? undefined
		: spot - sim.currentPlay.state.current.scrimmage;
};

// Like Play.boundedYds, but late in the game if the winning team can kneel out the clock, it's better to go down somewhere safe rather than scoring a TD, because scoring gives the opponent the ball back with a chance to score
export const boundedYdsBallCarrier = (sim: GoDownHost, ydsRaw: number) => {
	const yds = sim.currentPlay.boundedYds(ydsRaw);

	const state = sim.currentPlay.state.current;
	const scrimmageGoDown = getScrimmageToGoDown(sim);
	if (
		scrimmageGoDown !== undefined &&
		state.scrimmage + yds > scrimmageGoDown
	) {
		return scrimmageGoDown - state.scrimmage;
	}

	return yds;
};

type CurrentPlayState = GoDownHost["currentPlay"]["state"]["current"];

// Same down logic as checkDownAtEndOfPlay in stateTransition.ts
const planGoDownSpot = (sim: GoDownHost, state: CurrentPlayState) => {
	if (state.numPossessionChanges > 0) {
		// Just got the ball, so no need to return it
		return { nextDown: 1, scrimmageGoDown: state.scrimmage };
	}
	if (state.firstDownLine < 100) {
		// Go a few yards past the first down line to be sure, unless that's too close to the goal line
		return {
			nextDown: 1,
			scrimmageGoDown: Math.max(
				state.scrimmage,
				Math.min(
					state.firstDownLine +
						randIntWith(
							sim.rng,
							GO_DOWN_PAST_FIRST_DOWN.min,
							GO_DOWN_PAST_FIRST_DOWN.max,
						),
					99,
				),
			),
		};
	}
	// Goal to go, so no first down is possible
	return {
		nextDown: state.downIncremented ? state.down : state.down + 1,
		scrimmageGoDown: 99,
	};
};

// Where the ball carrier should go down to kneel out the clock, or undefined if they should try to score
const getScrimmageToGoDown = (sim: GoDownHost) => {
	const quarter = sim.team[0].stat.ptsQtrs.length;
	if (
		quarter !== sim.settings.numPeriods ||
		sim.twoPointConversionTeam !== undefined
	) {
		return;
	}

	const state = sim.currentPlay.state.current;

	const lead = state.pts[state.o] - state.pts[state.d];
	if (lead <= 0 || lead + 6 > GO_DOWN_MAX_LEAD_AFTER_TD) {
		return;
	}

	const plan = planGoDownSpot(sim, state);
	const { nextDown } = plan;

	// Make sure there's room to kneel
	const scrimmageGoDown = Math.max(plan.scrimmageGoDown, GO_DOWN_MIN_SCRIMMAGE);

	// Ignores the time this play takes, which is conservative
	const numKneels = getNumKneelsToRunOutClock(sim, {
		nextDown,
		numTimeouts: timeoutsCountedOn({
			lead,
			timeoutsLeft: sim.clockState.timeouts[state.d],
		}),
	});

	if (
		hasRoomToKneel({ numKneels, scrimmage: scrimmageGoDown }) &&
		sim.rng() >= sim.rules.probForgetToGoDown()
	) {
		return scrimmageGoDown;
	}
};
