import type { PlayByPlayEventOutput } from "@fne/football";
import type { ReactNode } from "react";
import { getField } from "../../../common/utils.ts";

export type EventOfType<T extends PlayByPlayEventOutput["type"]> = Extract<
	PlayByPlayEventOutput,
	{ type: T }
>;

export type TextContext = {
	numPeriods: number;
	touchdownText: string;
	showYdsOnTD: boolean;
};

export const UNHANDLED = Symbol("unhandled");

export type TextResult = ReactNode | undefined | typeof UNHANDLED;

// Handle touchdowns, 2 point conversions, and 2 point conversion returns by the defense
export const getTextContext = (
	event: PlayByPlayEventOutput,
	numPeriods: number,
): TextContext => {
	const twoPointConversionTeam = getField(event, "twoPointConversionTeam");
	if (twoPointConversionTeam === undefined) {
		return { numPeriods, touchdownText: "a touchdown", showYdsOnTD: true };
	}
	if (twoPointConversionTeam === getField(event, "t")) {
		return {
			numPeriods,
			touchdownText: "a two-point conversion",
			showYdsOnTD: false,
		};
	}
	return { numPeriods, touchdownText: "two points", showYdsOnTD: true };
};
