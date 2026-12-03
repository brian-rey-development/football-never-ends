import { completionFeatures, fieldGoalFeatures } from "@fne/football";
import type { Sample } from "./logistic.ts";
import type { RowReader } from "./rowReader.ts";

export const ADVANCED_COLUMNS = [
	"season_type",
	"down",
	"ydstogo",
	"yardline_100",
	"pass_attempt",
	"sack",
	"qb_spike",
	"two_point_attempt",
	"air_yards",
	"complete_pass",
	"field_goal_attempt",
	"kick_distance",
	"field_goal_result",
	"play_type",
	"qb_dropback",
	"qb_scramble",
	"qb_kneel",
	"epa",
] as const;

export type AdvancedReader = RowReader<(typeof ADVANCED_COLUMNS)[number]>;

export type AdvancedSample = Sample & { season: number };

const REGULAR_SEASON = "REG";
const MADE = "made";
const DOWNS: readonly number[] = [1, 2, 3, 4];

// Aimed passes from scrimmage: no sacks, spikes or tries, and nflverse has to know how far the ball travelled
export const passSample = (
	r: AdvancedReader,
	season: number,
): AdvancedSample | undefined => {
	const airYards = r.number("air_yards");
	const down = r.number("down");
	const toGo = r.number("ydstogo");
	const yardsToGoal = r.number("yardline_100");
	if (
		!r.flag("pass_attempt") ||
		r.flag("sack") ||
		r.flag("qb_spike") ||
		r.flag("two_point_attempt") ||
		airYards === undefined ||
		down === undefined ||
		!DOWNS.includes(down) ||
		toGo === undefined ||
		yardsToGoal === undefined
	) {
		return undefined;
	}
	return {
		season,
		x: completionFeatures({ airYards, down, toGo, yardsToGoal }),
		y: r.flag("complete_pass") ? 1 : 0,
	};
};

// Every field goal try with a known distance, blocked ones counting as misses
export const fieldGoalSample = (
	r: AdvancedReader,
	season: number,
): AdvancedSample | undefined => {
	const distance = r.number("kick_distance");
	const result = r.text("field_goal_result");
	if (
		!r.flag("field_goal_attempt") ||
		distance === undefined ||
		result === ""
	) {
		return undefined;
	}
	return {
		season,
		x: fieldGoalFeatures(distance),
		y: result === MADE ? 1 : 0,
	};
};

export const isRegularSeason = (r: AdvancedReader) =>
	r.text("season_type") === REGULAR_SEASON;

const SCRIMMAGE_PLAY_TYPES = new Set(["pass", "run"]);

export type PlayEpa = { kind: "dropback" | "run"; epa: number };

// nflfastR's own split: dropbacks are attempts, sacks and scrambles, runs are designed runs without kneels, no-plays and tries left out
export const playEpa = (r: AdvancedReader): PlayEpa | undefined => {
	const epa = r.number("epa");
	if (
		epa === undefined ||
		!SCRIMMAGE_PLAY_TYPES.has(r.text("play_type")) ||
		r.flag("two_point_attempt")
	) {
		return undefined;
	}
	if (r.flag("qb_dropback")) {
		return { kind: "dropback", epa };
	}
	return r.text("play_type") === "run" &&
		!r.flag("qb_scramble") &&
		!r.flag("qb_kneel")
		? { kind: "run", epa }
		: undefined;
};
