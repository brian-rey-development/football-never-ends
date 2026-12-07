import type { PlayByPlayEventOutput } from "@fne/football";
import { Text } from "@fne/ui";
import { copy, fill } from "../../copy.ts";
import { UNHANDLED, type EventOfType, type TextResult } from "./textContext.ts";

const T = copy.liveGamePlayback;

const distanceText = (event: EventOfType<"penalty">) => {
	const spotFoulText = event.tackOn
		? " from the end of the play"
		: event.spotFoul
			? " from the spot of the foul"
			: "";
	const automaticFirstDownText = event.automaticFirstDown
		? " and an automatic first down"
		: "";
	if (event.halfDistanceToGoal) {
		return `Half the distance to the goal${automaticFirstDownText}`;
	}
	if (event.placeOnOne) {
		return `The ball will be placed at the 1 yard line${automaticFirstDownText}`;
	}
	return `${event.yds} yards${spotFoulText}${automaticFirstDownText}`;
};

const decisionLabel = (event: EventOfType<"penalty">) =>
	event.decision === "accept" ? (
		<>
			{event.offsetStatus === "overrule" ? T.enforced : T.accepted}{" "}
			<Text tone="alert" className="glyphicon glyphicon-stop" />
		</>
	) : (
		<>
			{event.offsetStatus === "overrule" ? T.overruled : T.declined}{" "}
			<Text tone="muted" className="glyphicon glyphicon-stop" />
		</>
	);

const decisionText = (event: EventOfType<"penalty">) => {
	if (event.offsetStatus === "offset") {
		return undefined;
	}
	return (
		<>
			{" "}
			- <b>{decisionLabel(event)}</b>
			<Text tone="muted" as="div">
				{distanceText(event)}
			</Text>
		</>
	);
};

const penaltyText = (event: EventOfType<"penalty">) => (
	<>
		{fill(T.penalty, { penalty: event.penaltyName.toLowerCase() })}
		{event.names.length > 0 ? ` on ${event.names[0]}` : ""}
		{decisionText(event)}
	</>
);

const penaltyCountText = (event: EventOfType<"penaltyCount">) =>
	`There are ${event.count} ${
		event.offsetStatus === "offset" ? "offsetting " : ""
	}penalties on the play${
		event.offsetStatus === "offset"
			? ", the previous down will be replayed"
			: ""
	}`;

export const getPenaltyText = (event: PlayByPlayEventOutput): TextResult => {
	switch (event.type) {
		case "penaltyCount":
			return penaltyCountText(event);
		case "penalty":
			return penaltyText(event);
		case "flag":
			return (
				<>
					<span className="glyphicon glyphicon-stop app-caution" /> {T.flag}{" "}
					<span className="glyphicon glyphicon-stop app-caution" />
				</>
			);
		default:
			return UNHANDLED;
	}
};
