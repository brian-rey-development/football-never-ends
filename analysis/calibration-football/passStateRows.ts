import { passStateIndex } from "@fne/football/sim";
import { NFL_PERIODS, NFL_QUARTER_MINUTES } from "./constants.ts";
import { REGULAR_SEASON, isScrimmagePlay } from "./nflRows.ts";
import type { RowReader } from "./rowReader.ts";
import type { StateAttempt } from "./passStateLikelihoods.ts";

export const PASS_STATE_COLUMNS = [
	"season_type",
	"play_type",
	"sack",
	"qb_scramble",
	"qb_kneel",
	"qb_spike",
	"two_point_attempt",
	"down",
	"ydstogo",
	"yardline_100",
	"air_yards",
	"complete_pass",
	"interception",
	"yards_after_catch",
	"qtr",
	"quarter_seconds_remaining",
	"score_differential",
] as const;

export type PassStateRow = RowReader<(typeof PASS_STATE_COLUMNS)[number]>;

const SECONDS_PER_MINUTE = 60;

// A pass that is thrown on a scrimmage down and is not a sack. A scramble is a run, a spike is not a pass of the offense and a two point try is not a scrimmage play.
export const isPassRow = (r: PassStateRow) =>
	r.text("season_type") === REGULAR_SEASON &&
	r.text("play_type") === "pass" &&
	!r.flag("sack") &&
	isScrimmagePlay(r);

const stateOf = (r: PassStateRow) => {
	const quarter = r.number("qtr");
	const seconds = r.number("quarter_seconds_remaining");
	const scoreDiff = r.number("score_differential");
	if (
		quarter === undefined ||
		seconds === undefined ||
		scoreDiff === undefined
	) {
		return undefined;
	}
	return passStateIndex({
		quarter,
		numPeriods: NFL_PERIODS,
		minutesLeft: seconds / SECONDS_PER_MINUTE,
		quarterMinutes: NFL_QUARTER_MINUTES,
		scoreDiff,
	});
};

// The passes the shifts of build-pass-state.ts are fitted on, and the ones build-yardage-fit.ts leaves out, so that the tables of the one and the shifts of the other together give every pass of the NFL once
export const isStatePass = (r: PassStateRow) =>
	isPassRow(r) && stateOf(r) !== undefined;
export const isOutsideStatePass = (r: PassStateRow) =>
	isPassRow(r) && stateOf(r) === undefined;

type Scene = {
	air: number | undefined;
	down: number | undefined;
	toGo: number | undefined;
	toGoal: number | undefined;
};

const sceneOf = (r: PassStateRow): Scene => ({
	air: r.number("air_yards"),
	down: r.number("down"),
	toGo: r.number("ydstogo"),
	toGoal: r.number("yardline_100"),
});

const isKnown = (s: Scene): s is { [K in keyof Scene]: number } =>
	Object.values(s).every((v) => v !== undefined);

export const toAttempt = (
	r: PassStateRow,
	season: number,
): StateAttempt | undefined => {
	const state = stateOf(r);
	const scene = sceneOf(r);
	if (!isPassRow(r) || state === undefined || !isKnown(scene)) {
		return undefined;
	}
	return {
		...scene,
		state,
		season,
		scoreDiff: r.number("score_differential") ?? 0,
		complete: r.flag("complete_pass"),
		interception: r.flag("interception"),
		yac: r.number("yards_after_catch"),
	};
};
