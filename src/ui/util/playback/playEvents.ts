import type { TeamNum } from "@fne/football";
import { addPlay, getCurrentPlay } from "./plays.ts";
import { getScoreInfo } from "./scoreInfo.ts";
import type { Event, PlayEvent, SportState } from "./types.ts";

const SCRIMMAGE_TOUCHBACK = 20;
const SHOOTOUT_DISTANCE = 33;
const SHOOTOUT_TO_GO = 10;

export const startsSubPlay = (e: Event) =>
	e.type === "kickoffReturn" ||
	e.type === "puntReturn" ||
	e.type === "fumbleRecovery" ||
	e.type === "interceptionReturn";

// These events start a sub-play, by the team that now has the ball
export const startSubPlay = (
	sportState: SportState,
	e: Event,
	eventT: TeamNum | undefined,
) => {
	const prevPlay = getCurrentPlay(sportState);
	if (e.type === "fumbleRecovery" && e.lost) {
		prevPlay.turnover = true;
	}
	if (e.type === "fumbleRecovery") {
		// e.yds in fumble is the return yards, ydsBefore is where the turnover actually happens
		prevPlay.yards += e.ydsBefore;
	}

	addPlay(sportState, {
		down: prevPlay.down,
		toGo: prevPlay.toGo,
		scrimmage: prevPlay.scrimmage + prevPlay.yards,
		intendedPossessionChange: false,
		subPlay: true,
		t: eventT,
	});
};

export const startShootoutState = (sportState: SportState) => {
	sportState.plays = [];
	sportState.awaitingAfterTouchdown = false;
	sportState.awaitingKickoff = false;
	sportState.awaitingShootout = true;
	sportState.scrimmage = 1;
	sportState.toGo = SHOOTOUT_TO_GO;

	// Away team
	sportState.t = 1;
	addPlay(sportState, {
		down: 1,
		toGo: SHOOTOUT_TO_GO,
		scrimmage: 100 - SHOOTOUT_DISTANCE,
		intendedPossessionChange: false,
		subPlay: false,
		t: 1,
	});
};

export const startShootoutShot = (
	sportState: SportState,
	eventT: TeamNum | undefined,
) => {
	if (sportState.awaitingShootout) {
		sportState.plays.pop();
		sportState.awaitingShootout = false;
	}

	addPlay(sportState, {
		down: 1,
		toGo: SHOOTOUT_TO_GO,
		// Home team is kicking in the opposite direction
		scrimmage: eventT === 0 ? SHOOTOUT_DISTANCE : 100 - SHOOTOUT_DISTANCE,
		intendedPossessionChange: false,
		subPlay: false,
		t: eventT,
	});
};

export const countsTowardsPlay = (e: PlayEvent) =>
	e.type === "dropback" || e.type === "handoff" || e.type === "kneel";

type BallMovingEvent = Extract<
	PlayEvent,
	{
		type:
			| "kickoffReturn"
			| "punt"
			| "puntReturn"
			| "fumbleRecovery"
			| "interception"
			| "interceptionReturn"
			| "sack"
			| "passComplete"
			| "run"
			| "kneel";
	}
>;

const movesBall = (e: PlayEvent): e is BallMovingEvent =>
	e.type === "kickoffReturn" ||
	e.type === "punt" ||
	e.type === "puntReturn" ||
	e.type === "fumbleRecovery" ||
	e.type === "interception" ||
	e.type === "interceptionReturn" ||
	e.type === "sack" ||
	e.type === "passComplete" ||
	e.type === "run" ||
	e.type === "kneel";

export const updatePlayYards = (sportState: SportState, e: PlayEvent) => {
	const play = getCurrentPlay(sportState);

	if (e.type === "kickoff") {
		// yds is the distance kicked to
		play.yards = 100 - sportState.scrimmage - e.yds;
		return;
	}
	if (!movesBall(e)) {
		return;
	}

	const reversedField = play.t !== sportState.t;

	// Temporarily update play.yards with the from yardage in this play. Final value for next line of scrimmage comes in subsequent clock event
	if (
		(e.type === "fumbleRecovery" || e.type === "interceptionReturn") &&
		e.touchback
	) {
		// (100 - play.scrimmage) is for the case when scrimmage is further than 100 (never happens?) or less than 100 (presumably momentum carried defender a yard or two into the endzone)
		play.yards = -SCRIMMAGE_TOUCHBACK + (100 - play.scrimmage);
	} else {
		play.yards += (reversedField ? -1 : 1) * e.yds;
	}
};

export const updatePlayTags = (
	sportState: SportState,
	e: PlayEvent,
	isScoringEvent: boolean,
) => {
	const play = getCurrentPlay(sportState);

	if (e.type === "kickoff" || e.type === "onsideKick" || e.type === "punt") {
		play.intendedPossessionChange = true;
	}

	if (isScoringEvent) {
		const scoreInfo = getScoreInfo(e);
		if (scoreInfo) {
			play.scoreInfo = scoreInfo;
		}
	}

	if (e.type === "extraPointAttempt") {
		play.tagOverride = "XPA";
	} else if (e.type === "twoPointConversion") {
		play.tagOverride = "2PA";
	} else if (e.type === "shootoutShot") {
		play.tagOverride = "FGA";
	}
};
