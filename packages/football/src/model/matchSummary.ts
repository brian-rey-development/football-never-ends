import type { TeamNum } from "../playByPlay.ts";
import type { DriveResult, DriveSummary } from "./drives.ts";

export type SummaryDrive = [
	t: TeamNum,
	start: number,
	plays: number,
	yards: number,
	seconds: number,
	result: DriveResult,
];

// Saved with every game: the win probability before each snap and at the final whistle, in thousandths, and one row per drive
export type MatchSummary = {
	v: 1;
	wp: number[];
	drives: SummaryDrive[];
};

const THOUSANDTHS = 1000;

export const encodeMatchSummary = (
	wp: readonly number[],
	drives: readonly DriveSummary[],
): MatchSummary => ({
	v: 1,
	wp: wp.map((p) => Math.round(p * THOUSANDTHS)),
	drives: drives.map((d) => [
		d.t,
		d.start,
		d.plays,
		d.yards,
		d.seconds,
		d.result,
	]),
});
