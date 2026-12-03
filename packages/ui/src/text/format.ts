import { uiStrings } from "../host.ts";
import { signed } from "@fne/kernel";

const EN_DASH = "–";
const HALF_POINT = 2;

export const rangeText = (lo: number, hi: number) =>
	lo === hi ? String(lo) : `${lo}${EN_DASH}${hi}`;

export const scoreText = (a: number, b: number) => `${a}${EN_DASH}${b}`;

export const recordText = (won: number, lost: number, tied = 0) =>
	[won, lost, ...(tied > 0 ? [tied] : [])].join(EN_DASH);

// Point spreads round to the half point, and an even line reads "PK"
export const lineText = (line: number) => {
	const rounded = Math.round(line * HALF_POINT) / HALF_POINT;
	return rounded === 0
		? uiStrings().format.evenLine
		: signed(rounded, rounded % 1 === 0 ? 0 : 1);
};

export type Outcome = "win" | "loss" | "tie";

const OUTCOME_BY_LETTER: Record<string, Outcome> = {
	W: "win",
	L: "loss",
	T: "tie",
};

export const outcomeOf = (result: string): Outcome | undefined =>
	OUTCOME_BY_LETTER[result.trim().charAt(0).toUpperCase()];

export const OUTCOME_CLASS: Record<Outcome, string> = {
	win: "ds-win",
	loss: "ds-loss",
	tie: "",
};

export type Trend = "better" | "worse" | "neutral";

// A delta's color follows whether higher is better for that stat, never its sign alone
export const trendOf = (delta: number, higherIsBetter = true): Trend => {
	if (delta === 0) {
		return "neutral";
	}
	return delta > 0 === higherIsBetter ? "better" : "worse";
};

const TONE_SHARE = 0.15;

// In a league ranking only the top and bottom few carry a color, the ones a GM scans for
export const rankTrend = (rank: number, count: number): Trend => {
	const band = Math.max(1, Math.round(count * TONE_SHARE));
	return rank <= band ? "better" : rank > count - band ? "worse" : "neutral";
};

export const TREND_CLASS: Record<Trend, string> = {
	better: "ds-better",
	worse: "ds-worse",
	neutral: "",
};
