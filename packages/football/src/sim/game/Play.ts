import {
	isClockKeeper,
	clockPhase,
	type ClockSituation,
} from "../clockRules.ts";
import { type GameSimSettings } from "./settings.ts";
import type { ClockState } from "./PlayState.ts";
import { type TeamGameSim } from "../types.ts";
import type { Rng } from "@fne/kernel";
import {
	applyState,
	State,
	stateFieldsOf,
	type PlayHostState,
} from "./PlayState.ts";
import type { PlayByPlayLogger } from "./PlayByPlayLogger.ts";
import {
	getPenaltyInfo,
	UPDATE_SPOT_OF_ENFORCEMENT,
	type PlayEvent,
	type PlayEventPenalty,
	type StatChange,
	type WrappedPlayEvent,
} from "./playEvents.ts";
import { getStatChanges } from "./statChanges.ts";
import {
	checkDownAtEndOfPlay,
	type EventOutcome,
	updateState,
} from "./stateTransition.ts";
import {
	adjudicatePenalties,
	type PenaltyRollback,
} from "./penaltyAdjudication.ts";

// The members of the game a play reads when it starts and writes back when it is committed, and the services it records through
export interface PlayHost extends PlayHostState {
	readonly team: readonly [TeamGameSim, TeamGameSim];
	readonly settings: Pick<
		GameSimSettings,
		"scrimmageTouchbackKickoff" | "numPeriods" | "overtimeType"
	>;
	readonly clockState: Pick<ClockState, "clock" | "isClockRunning">;
	readonly rng: Rng;
	readonly playByPlay: Pick<PlayByPlayLogger, "logEvent" | "removeLastScore">;
	recordStat(...statChange: StatChange): void;
	clockSituation(): ClockSituation;
}

const noScore = (): EventOutcome => ({
	safety: false,
	td: false,
	touchback: false,
});

// A tack-on foul is added to the end of the run, a spot foul is enforced from the last spot of enforcement, and any other from the snap or the last clean-hands change of possession
const rollbackType = (event: PlayEventPenalty): PenaltyRollback["type"] => {
	if (event.tackOn) {
		return "tackOn";
	}
	return event.spotYds !== undefined
		? "spotOfEnforcement"
		: "cleanHandsChangeOfPossession";
};

export class Play {
	host: PlayHost;
	events: WrappedPlayEvent[] = [];
	state: {
		initial: State;
		current: State;
	};
	// The phase the clock draws are fitted by is the one at the snap, but a penalty replays the events after the clock has run
	clockPhaseAtSnap: number;
	clockKeeperAtSnap: boolean;
	nullifiedByPenalty = false;
	penaltyRollbacks: PenaltyRollback[] = [];
	cleanHandsChangeOfPossessionIndexes: number[] = [];
	spotOfEnforcementIndexes: number[] = [];

	constructor(
		host: PlayHost,
		clockPhaseAtSnap = clockPhase(host.clockSituation()),
		clockKeeperAtSnap = isClockKeeper(host.clockSituation()),
	) {
		this.host = host;
		this.clockPhaseAtSnap = clockPhaseAtSnap;
		this.clockKeeperAtSnap = clockKeeperAtSnap;
		const initial = new State(stateFieldsOf(host), {
			downIncremented: false,
			firstDownLine: undefined,
			numPossessionChanges: 0,
			madeLateFG: undefined,
			missedXP: undefined,
			pts: [host.team[0].stat.pts, host.team[1].stat.pts],
			twoPointConversionTeam: undefined,
			turnoverOnDowns: false,
		});
		this.state = { initial, current: initial.clone() };
	}

	// If there is going to be a possession change related to this yds quantity, do possession change before calling boundedYds
	boundedYds(yds: number) {
		const scrimmage = this.state.current.scrimmage;
		return Math.min(Math.max(yds, -scrimmage), 100 - scrimmage);
	}

	// A penalty's stats wait for adjudication, and its state change is applied there
	private addPenalty(event: PlayEventPenalty, statChanges: StatChange[]) {
		this.penaltyRollbacks.push({
			type: rollbackType(event),
			indexEvent: this.events.length,
		});
		const penaltyInfo = getPenaltyInfo(this.state.current, event);
		this.events.push({ event, statChanges, penaltyInfo });
		return noScore();
	}

	// "Clean hands" means the team gaining possession had no earlier penalty on this play
	private trackEnforcementSpots(event: PlayEvent, offenseBefore: number) {
		const index = this.events.length - 1;
		const offenseAfter = this.state.current.o;
		const cleanHands = this.events.every(
			({ event }) => event.type !== "penalty" || event.t !== offenseAfter,
		);
		if (offenseAfter !== offenseBefore && cleanHands) {
			this.cleanHandsChangeOfPossessionIndexes.push(index);
		}
		if (UPDATE_SPOT_OF_ENFORCEMENT.has(event.type)) {
			this.spotOfEnforcementIndexes.push(index);
		}
	}

	addEvent(event: PlayEvent): EventOutcome {
		const statChanges = getStatChanges(event, this.state.current);
		if (event.type === "penalty") {
			return this.addPenalty(event, statChanges);
		}
		for (const statChange of statChanges) {
			this.host.recordStat(...statChange);
		}
		this.events.push({ event, statChanges });
		const offenseBefore = this.state.current.o;
		const outcome = updateState(this, this.state.current, event);
		this.trackEnforcementSpots(event, offenseBefore);
		return outcome;
	}

	get numPenalties() {
		return this.penaltyRollbacks.length;
	}

	adjudicatePenalties(timeExpiredAtEndOfHalf: boolean) {
		adjudicatePenalties(this, timeExpiredAtEndOfHalf);
	}

	commit(timeExpiredAtEndOfHalf: boolean) {
		checkDownAtEndOfPlay(this.state.current);
		this.adjudicatePenalties(timeExpiredAtEndOfHalf);
		if (this.state.current.turnoverOnDowns) {
			this.host.playByPlay.logEvent({
				type: "turnoverOnDowns",
				clock: this.host.clockState.clock,
				t: this.state.current.d,
			});
		}
		applyState(this.host, this.state.current);
	}
}
