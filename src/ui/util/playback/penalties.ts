import type { ReactNode } from "react";
import { getCurrentPlay } from "./plays.ts";
import type { Event, PlayEvent, SportState } from "./types.ts";

type PenaltyEvent = Extract<PlayEvent, { type: "penalty" }>;

// A penalty might overturn a score or a turnover or multiple turnovers. In this case, we want to immediately update the play bar on the field, so it's no longer showing a turnover or score erroneously (looks weird after yardage changes). But we don't have the event for the actual reverted turnover/score yet. Solution? Look ahead and find it!
// We also need to handle punt returns here, in the case where a penalty on the play results in another down for the kicking team. Basically, anything that adds a subplay needs to be here, except kickoff returns because currently penalties there are always assessed on the return.
const removeLastScoreOrTurnoversOrPuntReturnIfNecessary = (
	sportState: SportState,
	upcomingEvents: Iterable<Event>,
) => {
	// Look at all events up until the next "clock" event, which is the start of the next play
	for (const event of upcomingEvents) {
		if (event.type === "clock") {
			break;
		}

		// For turnovers, look for a negative interception or a negative fumble recovery
		if (
			event.type === "stat" &&
			event.amt === -1 &&
			(event.s === "defInt" || event.s === "defFmbRec" || event.s === "pnt")
		) {
			sportState.plays.pop();

			// If we removed a sub-play, then the parent play can't be a turnover
			const prevPlay = sportState.plays.at(-1);
			if (prevPlay?.turnover) {
				prevPlay.turnover = false;
			}
		}

		// For scoring, there is a dedicated removeLastScore event which we can use rather than looking for negative values of scoring stats
		if (event.type === "removeLastScore") {
			sportState.plays.at(-1)!.scoreInfo = undefined;
		}
	}
};

const applyAcceptedPenalty = (sportState: SportState, e: PenaltyEvent) => {
	// Get the play only now, because the previous current play might have just been removed
	const play = getCurrentPlay(sportState);

	// For penalties before the snap, still count them (except awaitingAfterTouchdown, where these should never be true)
	if (!sportState.awaitingAfterTouchdown) {
		play.countsTowardsNumPlays = true;
		play.countsTowardsYards = true;
	}

	const reversedField = play.t !== sportState.t;
	let scrimmageAfter = e.scrimmageAfter;
	if (reversedField) {
		scrimmageAfter = 100 - scrimmageAfter;
	}

	// A foul added on after the play keeps the play's own yards; any
	// other accepted foul wipes the play out, so all of it is penalty
	const penaltyBase = e.tackOn ? play.scrimmage + play.yards : play.scrimmage;
	play.penaltyYards = scrimmageAfter - penaltyBase;
	play.yards = scrimmageAfter - play.scrimmage;
};

// Realize the flag by replacing the blank flag with the penalty details. Need to search prior plays in case the current play is a sub-play (like interception return, but flag was for offsides before the interception)
const realizeFlag = (
	sportState: SportState,
	e: PenaltyEvent,
	text: ReactNode,
	accept: boolean,
) => {
	for (let i = sportState.plays.length - 1; i >= 0; i--) {
		const flagPlay = sportState.plays[i]!;
		const flagIndex = flagPlay.flags.indexOf(null);
		if (flagIndex >= 0) {
			flagPlay.flags[flagIndex] = { text, accept };
			return;
		}
	}
	console.log("Flag not found", sportState.plays, e);
};

// For penalties that are not offsetting
export const processPenalty = (
	sportState: SportState,
	upcomingEvents: Iterable<Event>,
	e: PenaltyEvent,
	text: ReactNode,
) => {
	// Only apply yardage from accepted penalties. Otherwise if there are 2 penalties on the same play, the end result would be the same, but yardage would show up when applying the first declined penalty, which ruins the drama.
	// Same for change of possession, don't want to show it early if 2 penalties.
	const accept = e.decision === "accept";
	if (accept) {
		removeLastScoreOrTurnoversOrPuntReturnIfNecessary(
			sportState,
			upcomingEvents,
		);
		applyAcceptedPenalty(sportState, e);
	}

	realizeFlag(sportState, e, text, accept);
};

// Offsetting penalties are skipped by processPenalty. But we can find them here in penaltyCount, which corresponds with when text is generated for the play-by-play. No play since the down is replayed.
// Maybe accepted penalties that lead to replaying the down should also be considered here, but I'm not totally sure how to find those (!e.tackOn penalty events maybe?) and I'm not sure it's actually useful to do that (can have weird stuff like a 5 yard drive from 0 plays). https://www.nflpenalties.com/blog/what-is-a-play? argues similarly
export const processOffsettingPenalties = (
	sportState: SportState,
	upcomingEvents: Iterable<Event>,
	text: ReactNode,
) => {
	removeLastScoreOrTurnoversOrPuntReturnIfNecessary(sportState, upcomingEvents);

	// Get the play only now, because the previous current play might have just been removed
	const play = getCurrentPlay(sportState);

	play.countsTowardsNumPlays = false;
	play.yards = 0;
	play.penaltyYards = 0;

	play.flags = play.flags.map(() => ({ text, accept: false }));
};
