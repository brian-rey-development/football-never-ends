import { THREE_SCORE_LEAD } from "./clockRules.ts";
import { timeRemainingAfterKneels } from "./fourthDownRules.ts";
import { DOWN_COUNT } from "./situation.ts";

export const YARDS_NEEDED_TO_KNEEL = 3;

// The lead above which an offense kneels as if the defense had no timeouts. nflverse cannot place it more finely than 14 to 17 points (the plays where the rule and the NFL disagree are 87, 82, 80 and 83 of 5413 at 14, 15, 16 and 17, and the best lead of each season is 16, 14 and 15), so it is the three scores of THREE_SCORE_LEAD, which is also where the defense's own timeout rate falls, see clockRules.ts.
export const KNEEL_TIMEOUT_LEAD_LIMIT = THREE_SCORE_LEAD;

// The defense's timeouts a team that leads by lead counts on when it decides whether it can kneel out the clock. The same count is the one for going down short of the goal line, because both decisions ask what the defense can do with its timeouts.
export const timeoutsCountedOn = ({
	lead,
	timeoutsLeft,
	limit = KNEEL_TIMEOUT_LEAD_LIMIT,
}: {
	lead: number;
	timeoutsLeft: number;
	limit?: number;
}) => (lead >= limit ? 0 : timeoutsLeft);

// Kneels the offense needs to run out the clock from this down if the defense calls numTimeouts timeouts as early as it can, or undefined if it cannot be done. On fourth down the ball is turned over unless the play itself uses the rest of the time.
export const kneelsToRunOutClock = ({
	minutesLeft,
	down,
	numTimeouts,
}: {
	minutesLeft: number;
	down: number;
	numTimeouts: number;
}) => {
	const timeLeft = timeRemainingAfterKneels({
		minutesLeft,
		nextDown: down,
		lastDown: DOWN_COUNT,
		numTimeouts,
	});
	const index = timeLeft.findIndex((time) => time <= 0);
	return index >= 0 ? index + 1 : undefined;
};

// A kneel loses yards, so the ball needs room behind it for every kneel
export const hasRoomToKneel = ({
	numKneels,
	scrimmage,
}: {
	numKneels: number | undefined;
	scrimmage: number;
}) => numKneels !== undefined && scrimmage > YARDS_NEEDED_TO_KNEEL * numKneels;

// What the sim decides before it kneels, which is what the check against the NFL in kneelFitting.ts holds to its plays
export const canKneelOutClock = ({
	minutesLeft,
	down,
	scrimmage,
	lead,
	timeoutsLeft,
	limit = KNEEL_TIMEOUT_LEAD_LIMIT,
}: {
	minutesLeft: number;
	down: number;
	scrimmage: number;
	lead: number;
	timeoutsLeft: number;
	limit?: number;
}) => {
	const numTimeouts = timeoutsCountedOn({ lead, timeoutsLeft, limit });
	return hasRoomToKneel({
		numKneels: kneelsToRunOutClock({ minutesLeft, down, numTimeouts }),
		scrimmage,
	});
};
