import type { PlayByPlayEventOutput } from "@fne/football";
import { Text } from "@fne/ui";
import { copy } from "../../copy.ts";
import { richInline } from "../richText.tsx";
import { helpers } from "../helpers.ts";
import { local } from "../local.ts";
import { formatLiveGameStat } from "../formatLiveGameStat.ts";
import {
	UNHANDLED,
	type EventOfType,
	type TextContext,
	type TextResult,
} from "./textContext.ts";

const T = copy.liveGamePlayback;

const descriptionYdsTD = (
	yds: number,
	td: boolean,
	twoPointConversion: boolean,
	touchdownText: string,
	showYdsOnTD: boolean,
	seasonTouchdownStats: [number] | [number, number] | undefined, // undefined means old box score without this data
) => {
	const tdStats = () => {
		if (twoPointConversion || !seasonTouchdownStats) {
			return "";
		}
		if (seasonTouchdownStats.length === 1) {
			return formatLiveGameStat(seasonTouchdownStats[0], "RusTD", true);
		} else if (seasonTouchdownStats.length === 2) {
			return formatLiveGameStat(seasonTouchdownStats, ["PssTD", "RecTD"], true);
		}
	};
	if (td && showYdsOnTD) {
		return `${yds} yards${td ? ` and ${touchdownText}!${tdStats()}` : ""}`;
	}

	if (td) {
		return `${touchdownText}!${tdStats()}`;
	}

	return `${yds} yards`;
};

const fumbleRecoveryText = (
	event: EventOfType<"fumbleRecovery">,
	{ touchdownText }: TextContext,
) => {
	if (event.safety || event.touchback) {
		return (
			<>
				{event.lost ? (
					<>
						<Text tone="alert">{T.turnover}</Text>{" "}
					</>
				) : (
					""
				)}
				{richInline(T.fumbleEndzone, {
					name: event.names[0],
					result: event.safety ? T.safety : T.touchback,
				})}
			</>
		);
	}
	if (event.lost) {
		return (
			<>
				<Text tone="alert">{T.turnover}</Text>{" "}
				{richInline(T.recoveredFumble, { name: event.names[0] })}
				{event.td && event.yds < 1
					? ` in the endzone for ${touchdownText}!`
					: ` and returned it ${event.yds} yards${
							event.td ? ` for ${touchdownText}!` : ""
						}`}
			</>
		);
	}
	return `${event.names[0]} recovered the fumble${
		event.td ? ` and carried it into the endzone for ${touchdownText}!` : ""
	}`;
};

const interceptionReturnText = (
	event: EventOfType<"interceptionReturn">,
	{ touchdownText }: TextContext,
) => {
	const prefix = `${event.names[0]} `;
	if (event.touchback) {
		return `${prefix}stays in the endzone for a touchback`;
	}
	return `${prefix}returned the interception ${event.yds} yards${
		event.td ? ` for ${touchdownText}!` : ""
	}`;
};

const passCompleteText = (
	event: EventOfType<"passComplete">,
	{ touchdownText, showYdsOnTD }: TextContext,
) => {
	if (event.safety) {
		return `${event.names[0]} completed a pass to ${
			event.names[1]
		} but ${helpers.pronoun(
			local.getState().gender,
			"he",
		)} was tackled in the endzone for a safety!`;
	}
	const result = descriptionYdsTD(
		event.yds,
		event.td,
		event.twoPointConversionTeam !== undefined,
		touchdownText,
		showYdsOnTD,
		event.totalPssTD !== undefined && event.totalRecTD !== undefined
			? [event.totalPssTD, event.totalRecTD]
			: undefined,
	);
	return `${event.names[0]} completed a pass to ${event.names[1]} for ${result}`;
};

const runText = (
	event: EventOfType<"run">,
	{ touchdownText, showYdsOnTD }: TextContext,
) => {
	if (event.safety) {
		return `${event.names[0]} was tackled in the endzone for a safety!`;
	}
	const result = descriptionYdsTD(
		event.yds,
		event.td,
		event.twoPointConversionTeam !== undefined,
		touchdownText,
		showYdsOnTD,
		event.totalRusTD !== undefined ? [event.totalRusTD] : undefined,
	);
	return `${event.names[0]} rushed for ${result}`;
};

const interceptionText = (event: EventOfType<"interception">) => (
	<>
		<Text tone="alert">
			{richInline(T.intercepted, { name: event.names[0] })}
		</Text>
		{formatLiveGameStat(
			[event.totalPssInt, event.totalDefInt],
			["PssInt", "DefInt"],
			true,
		)}
	</>
);

const sackText = (event: EventOfType<"sack">) =>
	`${event.names[0]} was sacked by ${event.names[1]} for a ${
		event.safety ? "safety!" : `${Math.abs(event.yds)} yard loss`
	}${formatLiveGameStat(event.totalDefSk, "DefSk", true)}`;

const fumbleText = (event: EventOfType<"fumble">) =>
	`${event.names[0]} fumbled the ball${formatLiveGameStat(event.totalFmb, "Fmb", true)}! Forced fumble by ${event.names[1]}${formatLiveGameStat(event.totalDefFmbFrc, "FmbFrc", true)}`;

// If names.length is 1, its a QB keeper, no need to log the handoff
const handoffText = (event: EventOfType<"handoff">) =>
	event.names.length > 1
		? `${event.names[0]} hands the ball off to ${event.names[1]}`
		: undefined;

export const getScrimmageText = (
	event: PlayByPlayEventOutput,
	context: TextContext,
): TextResult => {
	switch (event.type) {
		case "fumble":
			return fumbleText(event);
		case "fumbleRecovery":
			return fumbleRecoveryText(event, context);
		case "interception":
			return interceptionText(event);
		case "interceptionReturn":
			return interceptionReturnText(event, context);
		case "sack":
			return sackText(event);
		case "dropback":
			return `${event.names[0]} drops back to pass`;
		case "passComplete":
			return passCompleteText(event, context);
		case "passIncomplete":
			return event.names[1]
				? `Incomplete pass to ${event.names[1]}`
				: `${event.names[0]} threw the ball away`;
		case "handoff":
			return handoffText(event);
		case "run":
			return runText(event, context);
		case "kneel":
			return `${event.names[0]} kneels`;
		default:
			return UNHANDLED;
	}
};
