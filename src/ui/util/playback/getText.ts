import type { PlayByPlayEventOutput } from "@fne/football";
import {
	getGameFlowText,
	getShootoutText,
	getSpecialTeamsText,
} from "./gameFlowText.tsx";
import { getKickText } from "./kickText.ts";
import { getPenaltyText } from "./penaltyText.tsx";
import { getScrimmageText } from "./scrimmageText.tsx";
import {
	getTextContext,
	UNHANDLED,
	type TextContext,
	type TextResult,
} from "./textContext.ts";

const TEXT_GROUPS: ((
	event: PlayByPlayEventOutput,
	context: TextContext,
) => TextResult)[] = [
	getGameFlowText,
	getKickText,
	getScrimmageText,
	getPenaltyText,
	getSpecialTeamsText,
	getShootoutText,
];

export const getText = (event: PlayByPlayEventOutput, numPeriods: number) => {
	const context = getTextContext(event, numPeriods);

	for (const group of TEXT_GROUPS) {
		const text = group(event, context);
		if (text !== UNHANDLED) {
			return text;
		}
	}

	throw new Error(`No text for "${event.type}"`);
};
