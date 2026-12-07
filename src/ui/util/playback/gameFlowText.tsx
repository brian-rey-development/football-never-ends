import type { PlayByPlayEventOutput } from "@fne/football";
import { Text } from "@fne/ui";
import { copy } from "../../copy.ts";
import { getPeriodName } from "../../../common/getPeriodName.ts";
import { helpers } from "../helpers.ts";
import { UNHANDLED, type TextContext, type TextResult } from "./textContext.ts";

const T = copy.liveGamePlayback;

const overtimeText = (overtimes: number) =>
	`Start of ${overtimes === 1 ? "" : `${helpers.ordinal(overtimes)} `} overtime`;

export const getGameFlowText = (
	event: PlayByPlayEventOutput,
	{ numPeriods }: TextContext,
): TextResult => {
	switch (event.type) {
		case "injury":
			return `${event.names[0]} was injured!`;
		case "quarter":
			return `Start of ${helpers.ordinal(event.quarter)} ${getPeriodName(
				numPeriods,
			)}`;
		case "overtime":
			return overtimeText(event.overtimes);
		case "gameOver":
			return "End of game";
		case "timeout":
			return `Timeout, ${event.offense ? "offense" : "defense"} (${
				event.numLeft
			} remaining)${event.toStopClock ? " to stop the clock" : ""}`;
		case "twoMinuteWarning":
			return "Two minute warning";
		case "turnoverOnDowns":
			return <Text tone="alert">{T.turnoverOnDowns}</Text>;
		default:
			return UNHANDLED;
	}
};

export const getSpecialTeamsText = (
	event: PlayByPlayEventOutput,
): TextResult => {
	switch (event.type) {
		case "extraPointAttempt":
			return `${event.names[0]} comes on for an extra point attempt`;
		case "fieldGoalAttempt":
			return `${event.names[0]} comes on for a ${
				event.yds
			} yard field goal attempt`;
		case "twoPointConversion":
			return "Two-point conversion attempt";
		case "goingForItOn4th":
			return "The offense stays on the field, they're going for it on 4th down!";
		case "puntTeam":
			return "The punt team takes the field";
		case "twoPointConversionFailed":
			return "Two-point conversion failed";
		default:
			return UNHANDLED;
	}
};

export const getShootoutText = (event: PlayByPlayEventOutput): TextResult => {
	switch (event.type) {
		case "shootoutStart":
			return `The game will now be decided by a field goal shootout with ${event.rounds} rounds!`;
		case "shootoutShot":
			return `Kick ${event.att}: ${event.names[0]} ${event.made ? "made" : "missed"} a ${
				event.yds
			} yard field goal`;
		case "shootoutTie":
			return `The shootout is tied! Teams will alternate kicks until there is a winner`;
		default:
			return UNHANDLED;
	}
};
