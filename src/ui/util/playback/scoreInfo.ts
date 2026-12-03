import type { PlayByPlayEventOutput } from "@fne/football";
import { getField } from "../../../common/utils.ts";

type ScoreType = "XP" | "FG" | "TD" | "2P" | "SF" | "SH";

type ScoreKind = {
	type: ScoreType;
	long: string;
	points: number;
	sPts: number;
};

const TOUCHDOWN_POINTS = 6;
const TWO_POINT_POINTS = 2;
const FIELD_GOAL_POINTS = 3;
const SAFETY_POINTS = 2;

const scoreKind = (
	type: ScoreType,
	long: string,
	points: number,
	sPts = 0,
): ScoreKind => ({ type, long, points, sPts });

const getScoreKind = (event: PlayByPlayEventOutput): ScoreKind | undefined => {
	if (event.type === "extraPoint") {
		return scoreKind("XP", "Extra point", event.made ? 1 : 0);
	}
	if (event.type === "fieldGoal") {
		return scoreKind("FG", "Field goal", event.made ? FIELD_GOAL_POINTS : 0);
	}
	if (event.type === "shootoutShot") {
		return scoreKind("SH", "Shootout", 0, event.made ? 1 : 0);
	}
	if (getField(event, "td")) {
		if (getField(event, "twoPointConversionTeam") !== undefined) {
			return scoreKind("2P", "Two-point conversion", TWO_POINT_POINTS);
		}
		return scoreKind("TD", "Touchdown", TOUCHDOWN_POINTS);
	}
	if (event.type === "twoPointConversionFailed") {
		return scoreKind("2P", "Two-point conversion", 0);
	}
	if (getField(event, "safety")) {
		// Safety is recorded as part of a play by the team with the ball, so for scoring purposes we need to swap the teams here and below
		return scoreKind("SF", "Safety", SAFETY_POINTS);
	}
};

export const getScoreInfo = (event: PlayByPlayEventOutput) => {
	const kind = getScoreKind(event);
	if (!kind) {
		return;
	}

	const { sPts, ...scoreInfo } = kind;
	return { ...scoreInfo, sPts: sPts > 0 ? sPts : undefined };
};

// This is needed for scoringSummary in box scores from back when the events were stored as text
export const getScoreInfoOld = (text: string) => {
	let type: "XP" | "FG" | "TD" | "2P" | "SF" | undefined;
	let points = 0;

	if (text.includes("extra point")) {
		type = "XP";
		if (text.includes("made")) {
			points = 1;
		}
	} else if (text.includes("field goal")) {
		type = "FG";
		if (text.includes("made")) {
			points = FIELD_GOAL_POINTS;
		}
	} else if (text.includes("touchdown")) {
		type = "TD";
		points = TOUCHDOWN_POINTS;
	} else if (text.toLowerCase().includes("two point")) {
		type = "2P";
		if (!text.includes("failed")) {
			points = TWO_POINT_POINTS;
		}
	} else if (text.includes("safety")) {
		type = "SF";
		points = SAFETY_POINTS;
	}

	if (type !== undefined) {
		return {
			type,
			long: "",
			points,
			sPts: undefined as undefined | number,
		};
	}
};
