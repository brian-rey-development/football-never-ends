import type { TeamNum } from "@fne/football";
import clsx from "clsx";
import { formatClock } from "../../../common/formatClock.ts";
import type { LiveGameEntry } from "../LiveGamePlaybackBase.ts";
import {
	formatDownAndDistance,
	scrimmageToFieldPos,
} from "./downAndDistance.ts";
import type { BoxScore, Event, SportState } from "./types.ts";

type ClockEvent = Extract<Event, { type: "clock" }>;

const getTextParts = (
	e: ClockEvent,
	boxScore: BoxScore,
	eventT: TeamNum | undefined,
	awaitingKickoff: boolean,
) => {
	if (e.awaitingAfterTouchdown) {
		return [];
	}
	if (awaitingKickoff) {
		return ["Kick off"];
	}

	const fieldPos = scrimmageToFieldPos(
		e.scrimmage,
		boxScore.teams[eventT!].abbrev,
		boxScore.teams[eventT === 0 ? 1 : 0].abbrev,
	);
	return [formatDownAndDistance(e.down, e.toGo, e.scrimmage), fieldPos];
};

const getClockEntry = (
	time: string,
	textParts: string[],
	eventT: TeamNum | undefined,
): LiveGameEntry => ({
	t: eventT,
	text: (
		<>
			{time}
			{textParts.map((part, i) => (
				<span
					className={clsx("app-clock-part", i === 0 && "app-clock-lead")}
					key={i}
				>
					{part}
				</span>
			))}
		</>
	),
	textOnly: false,
});

const syncSportState = (
	sportState: SportState,
	e: ClockEvent,
	eventT: TeamNum | undefined,
	awaitingKickoff: boolean,
	textParts: string[],
) => {
	if (eventT !== undefined && (awaitingKickoff || sportState.t !== eventT)) {
		sportState.t = eventT;
		sportState.plays = [];
	}
	sportState.awaitingAfterTouchdown = e.awaitingAfterTouchdown;
	sportState.awaitingKickoff = awaitingKickoff;
	sportState.text = textParts.join(", ");
	sportState.newPeriodText = undefined;
	sportState.scrimmage = e.scrimmage;
	sportState.toGo = e.toGo;
};

// After touchdown, scrimmage is moved weirdly for the XP
export const settlePreviousPlay = (sportState: SportState, e: ClockEvent) => {
	if (sportState.awaitingAfterTouchdown) {
		return;
	}
	const prevPlay = sportState.plays.at(-2);
	if (!prevPlay) {
		return;
	}
	if (prevPlay.yards !== e.scrimmage - prevPlay.scrimmage) {
		console.log("Yards mismatch", prevPlay.yards, e.scrimmage, sportState, e);
	}
	prevPlay.yards = e.scrimmage - prevPlay.scrimmage;
};

type ClockResult = {
	entry: LiveGameEntry | undefined;
	awaitingKickoff: boolean;
};

// Updates the box score time and the sport state, and returns the feed entry, which is missing while awaiting the extra point
export const applyClock = (
	e: ClockEvent,
	boxScore: BoxScore,
	sportState: SportState,
	eventT: TeamNum | undefined,
): ClockResult => {
	const awaitingKickoff = e.awaitingKickoff !== undefined;
	const textParts = getTextParts(e, boxScore, eventT, awaitingKickoff);

	let entry: LiveGameEntry | undefined;
	if (!e.awaitingAfterTouchdown) {
		const time = formatClock(e.clock);
		entry = getClockEntry(time, textParts, eventT);
		boxScore.time = time;
	}

	syncSportState(sportState, e, eventT, awaitingKickoff, textParts);
	return { entry, awaitingKickoff };
};
