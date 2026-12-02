import { getBestPenaltyResult } from "./getBestPenaltyResult.ts";
import type { ClockState } from "./PlayState.ts";
import type { PlayByPlayLogger } from "./PlayByPlayLogger.ts";
import type {
	StatChange,
	WrappedPenaltyEvent,
	WrappedPlayEvent,
} from "./playEvents.ts";
import type { State } from "./PlayState.ts";
import type { GameSimSettings } from "./settings.ts";
import {
	checkDownAtEndOfPlay,
	type Snap,
	updateState,
} from "./stateTransition.ts";
import type { TeamGameSim } from "../types.ts";
import type { TeamNum } from "../../playByPlay.ts";

type Decision = "decline" | "accept" | "offset";
type OffsetStatus = "offset" | "overrule" | undefined;

export type PenaltyRollback = {
	type: "tackOn" | "spotOfEnforcement" | "cleanHandsChangeOfPossession";
	indexEvent: number;
};

// Each option is one decision per penalty, chosen by choosingTeam
type Ruling = {
	options: Decision[][];
	choosingTeam: TeamNum;
	offsetStatus: OffsetStatus;
};

// indexEvent is the last event replayed before the penalty is applied: undefined replays nothing, -1 rolls back every event
type Replay = { indexEvent: number | undefined; state: State; tackOn: boolean };

type PenaltyResult = Replay & {
	indexAccept: number;
	decisions: Decision[];
	statChanges: StatChange[];
};

type AdjudicationHost = Snap["host"] & {
	readonly team: readonly [
		Pick<TeamGameSim, "stat">,
		Pick<TeamGameSim, "stat">,
	];
	readonly settings: Pick<
		GameSimSettings,
		"numPeriods" | "scrimmageTouchbackKickoff"
	>;
	readonly clockState: Pick<ClockState, "clock">;
	readonly playByPlay: Pick<PlayByPlayLogger, "logEvent" | "removeLastScore">;
	recordStat(...statChange: StatChange): void;
};

export type Adjudicated = Snap & {
	readonly host: AdjudicationHost;
	readonly events: readonly WrappedPlayEvent[];
	readonly state: { readonly initial: State; current: State };
	readonly penaltyRollbacks: readonly PenaltyRollback[];
	readonly spotOfEnforcementIndexes: readonly number[];
	nullifiedByPenalty: boolean;
};

const otherTeam = (t: TeamNum): TeamNum => (t === 0 ? 1 : 0);

const possessionChangesBefore = (play: Adjudicated, indexEvent: number) =>
	play.events.filter(
		(event, i) => i <= indexEvent && event.event.type === "possessionChange",
	).length;

// Both after a change of possession roll back to it, one after it means clean hands for the team that gained the ball, and neither replays the down
const offsettingRuling = (
	play: Adjudicated,
): Pick<Ruling, "options" | "offsetStatus"> => {
	const [first, second] = [0, 1].map((i) =>
		possessionChangesBefore(play, play.penaltyRollbacks[i]!.indexEvent),
	) as [number, number];
	if (first === second && first > 0) {
		return { options: [["offset", "offset"]], offsetStatus: "offset" };
	}
	if (first > 0 || second > 0) {
		const options: Decision[][] =
			first > second ? [["accept", "decline"]] : [["decline", "accept"]];
		return { options, offsetStatus: "overrule" };
	}
	return { options: [["offset", "offset"]], offsetStatus: "offset" };
};

// Fouls on both teams, see section 3 of http://static.nfl.com/static/content/public/image/rulebook/pdfs/17_Rule14_Penalty_Enforcement.pdf
const crossRuling = (
	play: Adjudicated,
	penalties: WrappedPenaltyEvent[],
): Ruling => {
	const penalties5 = penalties.filter(({ event }) => event.penYds === 5);
	const penalties15 = penalties.filter(
		({ event }) => event.penYds === 15 || event.name === "Pass interference",
	);
	if (penalties5.length === 1 && penalties15.length === 1) {
		const options: Decision[][] =
			penalties15[0] === penalties[0]
				? [["accept", "decline"]]
				: [["decline", "accept"]];
		const choosingTeam = otherTeam(penalties15[0]!.event.t);
		return { options, choosingTeam, offsetStatus: "overrule" };
	}
	return { ...offsettingRuling(play), choosingTeam: 0 };
};

const rulingFor = (
	play: Adjudicated,
	penalties: WrappedPenaltyEvent[],
): Ruling => {
	const [first, second] = penalties;
	if (penalties.length === 1) {
		const options: Decision[][] = [["decline"], ["accept"]];
		return {
			options,
			choosingTeam: otherTeam(first!.event.t),
			offsetStatus: undefined,
		};
	}
	if (penalties.length !== 2) {
		throw new Error("Not supported");
	}
	if (first!.event.t !== second!.event.t) {
		return crossRuling(play, penalties);
	}
	const options: Decision[][] = [
		["decline", "decline"],
		["decline", "accept"],
		["accept", "decline"],
	];
	return {
		options,
		choosingTeam: otherTeam(first!.event.t),
		offsetStatus: undefined,
	};
};

const lastSpotBefore = (play: Adjudicated, indexEvent: number) => {
	const valid = play.spotOfEnforcementIndexes.filter((i) => i < indexEvent);
	return valid.length === 0 ? -1 : Math.max(...valid);
};

// A tack-on foul is enforced both from the snap and from the end of the run, and the better of the two is kept
const replaysFor = (
	play: Adjudicated,
	rollback: PenaltyRollback,
	offsetting: boolean,
): Replay[] => {
	const fromSnap = () => play.state.initial.clone();
	if (offsetting || rollback.type !== "tackOn") {
		const indexEvent = lastSpotBefore(play, rollback.indexEvent);
		return [{ indexEvent, state: fromSnap(), tackOn: false }];
	}
	const replays = [{ indexEvent: -1, state: fromSnap(), tackOn: false }];
	const indexEvent = play.spotOfEnforcementIndexes.at(-1)!;
	if (indexEvent > 0) {
		replays.push({ indexEvent, state: fromSnap(), tackOn: true });
	}
	return replays;
};

const replayEvents = (play: Adjudicated, { indexEvent, state }: Replay) => {
	if (indexEvent === undefined) {
		return;
	}
	for (let i = 0; i <= indexEvent; i++) {
		const event = play.events[i]!.event;
		// Only the penalty being enforced is applied, after the replay
		if (event.type !== "penalty") {
			updateState(play, state, event);
		}
	}
};

// Offsetting fouls replay the down like a defensive foul does, even with no time left, unless both came after a change of possession
const enforce = (
	play: Adjudicated,
	state: State,
	penalty: WrappedPenaltyEvent | undefined,
	offsetStatus: OffsetStatus,
	timeExpiredAtEndOfHalf: boolean,
) => {
	if (offsetStatus === "offset") {
		state.isClockRunning = false;
		if (timeExpiredAtEndOfHalf && state.numPossessionChanges === 0) {
			state.playUntimedPossession = true;
		}
	} else {
		updateState(play, state, penalty!.event);
		if (penalty!.penaltyInfo.onDefense && timeExpiredAtEndOfHalf) {
			state.playUntimedPossession = true;
		}
	}
	checkDownAtEndOfPlay(state);
};

const resultsFor = (
	play: Adjudicated,
	penalties: WrappedPenaltyEvent[],
	decisions: Decision[],
	offsetStatus: OffsetStatus,
	timeExpiredAtEndOfHalf: boolean,
): PenaltyResult[] => {
	const indexAccept = decisions.indexOf("accept");
	const indexOffset = decisions.indexOf("offset");
	const penalty = penalties[indexAccept];
	const statChanges =
		offsetStatus === "offset" || !penalty ? [] : penalty.statChanges;
	const fields = { indexAccept, decisions, statChanges };
	if (indexAccept < 0 && indexOffset < 0) {
		return [
			{
				...fields,
				indexEvent: undefined,
				state: play.state.current,
				tackOn: false,
			},
		];
	}
	const rollback =
		play.penaltyRollbacks[indexAccept] ?? play.penaltyRollbacks[indexOffset]!;
	const replays = replaysFor(play, rollback, decisions[0] === "offset");
	for (const replay of replays) {
		replayEvents(play, replay);
		enforce(play, replay.state, penalty, offsetStatus, timeExpiredAtEndOfHalf);
	}
	return replays.map((replay) => ({ ...fields, ...replay }));
};

// A pass interference foul with no yards of its own is announced with its spot yards, not as 0 yards from the spot
const announcedYards = ({ event }: WrappedPenaltyEvent) => {
	if (event.spotYds === undefined) {
		return { yds: event.penYds, spotFoul: false };
	}
	return event.penYds === 0
		? { yds: event.spotYds, spotFoul: false }
		: { yds: event.penYds, spotFoul: true };
};

const logPenalty = (
	play: Adjudicated,
	penalty: WrappedPenaltyEvent,
	decision: "decline" | "accept",
	result: PenaltyResult,
	offsetStatus: OffsetStatus,
) => {
	const { event, penaltyInfo } = penalty;
	const { yds, spotFoul } = announcedYards(penalty);
	play.host.playByPlay.logEvent({
		type: "penalty",
		automaticFirstDown: event.automaticFirstDown,
		clock: play.host.clockState.clock,
		decision,
		halfDistanceToGoal: penaltyInfo.halfDistanceToGoal,
		names: event.p ? [event.p.name] : [],
		offsetStatus,
		penaltyName: event.name,
		possessionAfter: result.state.o,
		placeOnOne: penaltyInfo.placeOnOne,
		scrimmageAfter: result.state.scrimmage,
		spotFoul,
		t: event.t,
		tackOn: result.tackOn,
		yds,
	});
};

// Declined penalties are announced first, then the accepted one
const logPenalties = (
	play: Adjudicated,
	penalties: WrappedPenaltyEvent[],
	result: PenaltyResult,
	offsetStatus: OffsetStatus,
) => {
	if (result.decisions.length > 1) {
		play.host.playByPlay.logEvent({
			type: "penaltyCount",
			clock: play.host.clockState.clock,
			count: result.decisions.length,
			offsetStatus,
		});
	}
	for (const type of ["decline", "accept"] as const) {
		for (const [i, penalty] of penalties.entries()) {
			if (result.decisions[i] === type) {
				logPenalty(play, penalty, type, result, offsetStatus);
			}
		}
	}
};

const reversal = (statChange: StatChange): StatChange => {
	const reversed = [...statChange] as StatChange;
	reversed[3] ??= 1;
	reversed[4] = true;
	return reversed;
};

// Penalties never reach the stats on their own, so only the accepted one's are added, and every other event after the rollback point is taken back
const reverseStats = (play: Adjudicated, result: PenaltyResult) => {
	const undone = play.events.flatMap((event, i) =>
		event.event.type !== "penalty" &&
		(result.indexEvent === undefined || i > result.indexEvent)
			? event.statChanges.map(reversal)
			: [],
	);
	const statChanges = [...result.statChanges, ...undone];
	for (const statChange of statChanges) {
		play.host.recordStat(...statChange);
	}
	const revertsScore = statChanges.some(
		([, p, stat]) =>
			(stat === "pts" && p === undefined) || stat.startsWith("fga"),
	);
	if (revertsScore) {
		play.host.playByPlay.removeLastScore();
	}
};

// The choosing team takes the best of every way to rule on the fouls
const bestResult = (
	play: Adjudicated,
	penalties: WrappedPenaltyEvent[],
	timeExpiredAtEndOfHalf: boolean,
) => {
	const { options, choosingTeam, offsetStatus } = rulingFor(play, penalties);
	const results = options.flatMap((decisions) =>
		resultsFor(
			play,
			penalties,
			decisions,
			offsetStatus,
			timeExpiredAtEndOfHalf,
		),
	);
	const { host } = play;
	const gameCanEndAtEndOfPeriod =
		host.team[0].stat.ptsQtrs.length >= host.settings.numPeriods;
	const result = getBestPenaltyResult(
		host.rng,
		results,
		play.state.initial,
		choosingTeam,
		timeExpiredAtEndOfHalf,
		gameCanEndAtEndOfPeriod,
	);
	return { result, offsetStatus };
};

// Only one penalty is ever accepted, so its result becomes the play's state
export const adjudicatePenalties = (
	play: Adjudicated,
	timeExpiredAtEndOfHalf: boolean,
) => {
	const penalties = play.events.filter(
		(event): event is WrappedPenaltyEvent => event.event.type === "penalty",
	);
	if (penalties.length === 0) {
		return;
	}
	const { result, offsetStatus } = bestResult(
		play,
		penalties,
		timeExpiredAtEndOfHalf,
	);
	logPenalties(play, penalties, result, offsetStatus);
	const offset = offsetStatus === "offset";
	play.nullifiedByPenalty =
		(result.indexAccept >= 0 && !result.tackOn) || offset;
	play.state.current = result.state;
	if (result.indexAccept >= 0 || offset) {
		reverseStats(play, result);
	}
};
