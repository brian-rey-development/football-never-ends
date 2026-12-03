import { FOURTH_DOWN } from "./constants.ts";
import { columnIndex, readerFor, type RowReader } from "./rowReader.ts";
import type { FourthDown, Play, TwoPointTry } from "./types.ts";

export { readerFor };

export const REQUIRED_COLUMNS = [
	"game_id",
	"posteam",
	"home_team",
	"away_team",
	"season_type",
	"play_type",
	"down",
	"ydstogo",
	"sack",
	"qb_scramble",
	"qb_kneel",
	"qb_spike",
	"two_point_attempt",
	"complete_pass",
	"interception",
	"air_yards",
	"yards_gained",
	"total_home_score",
	"total_away_score",
	"fumble",
	"passer_player_id",
	"rusher_player_id",
	"receiver_player_id",
	"yardline_100",
	"fourth_down_converted",
	"penalty",
	"desc",
	"pass_touchdown",
	"rush_touchdown",
	"drive",
	"two_point_conv_result",
	"qtr",
	"quarter_seconds_remaining",
	"score_differential",
] as const;

export type Column = (typeof REQUIRED_COLUMNS)[number];

export type NflReader = RowReader<Column>;

const SECONDS_PER_MINUTE = 60;

export const REGULAR_SEASON = "REG";
const EXCLUDED_FLAGS = ["qb_kneel", "qb_spike", "two_point_attempt"] as const;
// nflverse leaves every special-teams flag and play_type_nfl empty on no_play penalty rows (checked 2023-2025), so the description is the only signal
const SPECIAL_TEAMS_TEXT = /\b(?:punt|kick|field goal|extra point)/i;
const NO_PLAY = "no_play";

export const nflColumnIndex = (header: readonly string[]) =>
	columnIndex(header, REQUIRED_COLUMNS);

const getKind = (r: NflReader): Play["kind"] => {
	if (r.text("play_type") === "pass") {
		if (!r.flag("sack")) {
			return "pass";
		}
		return r.flag("fumble") ? "aborted" : "sack";
	}
	return r.flag("qb_scramble") ? "scramble" : "run";
};

type ScrimmageColumn = "play_type" | (typeof EXCLUDED_FLAGS)[number];

const isExcluded = (r: RowReader<ScrimmageColumn>) =>
	EXCLUDED_FLAGS.some((c) => r.flag(c));

export const isScrimmagePlay = (r: RowReader<ScrimmageColumn>) => {
	const playType = r.text("play_type");
	return (playType === "pass" || playType === "run") && !isExcluded(r);
};

export type ParsedPlay = { play?: Play; missingYards: boolean };

const passerOf = (r: NflReader, kind: Play["kind"]) => {
	if (kind === "pass") {
		return r.id("passer_player_id");
	}
	return kind === "scramble" ? r.id("rusher_player_id") : undefined;
};

const playIds = (r: NflReader, kind: Play["kind"]) => ({
	passerId: passerOf(r, kind),
	rusherId: kind === "run" ? r.id("rusher_player_id") : undefined,
	targetId: kind === "pass" ? r.id("receiver_player_id") : undefined,
});

const buildPlay = (
	r: NflReader,
	season: number,
	situation: {
		down: number;
		toGo: number;
		yardsToGoal: number;
		quarter: number;
		minutesLeft: number;
		scoreDiff: number;
		kind: Play["kind"];
		yds: number;
	},
): Play => ({
	...situation,
	td: r.flag("pass_touchdown") || r.flag("rush_touchdown"),
	drive: `${r.text("game_id")}|${r.text("posteam")}|${r.text("drive")}`,
	intendedYds: situation.kind === "pass" ? r.number("air_yards") : undefined,
	complete: r.flag("complete_pass"),
	interception: r.flag("interception"),
	period: season,
	...playIds(r, situation.kind),
	teamGame: `${r.text("game_id")}|${r.text("posteam")}`,
	team: `${season}|${r.text("posteam")}`,
});

export const toPlay = (r: NflReader, season: number): ParsedPlay => {
	const down = r.number("down");
	const toGo = r.number("ydstogo");
	if (!isScrimmagePlay(r) || down === undefined || toGo === undefined) {
		return { missingYards: false };
	}
	const yardsToGoal = r.number("yardline_100");
	const quarter = r.number("qtr");
	const seconds = r.number("quarter_seconds_remaining");
	const scoreDiff = r.number("score_differential");
	if (
		yardsToGoal === undefined ||
		quarter === undefined ||
		seconds === undefined ||
		scoreDiff === undefined
	) {
		return { missingYards: true };
	}
	const kind = getKind(r);
	const gained = r.number("yards_gained");
	const hasBall = kind !== "sack" && kind !== "aborted";
	if (hasBall && gained === undefined) {
		return { missingYards: true };
	}
	const yds = hasBall ? (gained ?? 0) : 0;
	return {
		missingYards: false,
		play: buildPlay(r, season, {
			down,
			toGo,
			yardsToGoal,
			quarter,
			minutesLeft: seconds / SECONDS_PER_MINUTE,
			scoreDiff,
			kind,
			yds,
		}),
	};
};

export const isNullifiedScrimmageSnap = (r: NflReader) =>
	r.text("play_type") === NO_PLAY &&
	r.flag("penalty") &&
	r.number("down") !== undefined &&
	!isExcluded(r) &&
	!SPECIAL_TEAMS_TEXT.test(r.text("desc"));

const FOURTH_DOWN_CHOICES = new Map<string, FourthDown["choice"]>([
	["pass", "go"],
	["run", "go"],
	["punt", "punt"],
	["field_goal", "fieldGoal"],
]);

export const toFourthDown = (r: NflReader): FourthDown | undefined => {
	const choice = FOURTH_DOWN_CHOICES.get(r.text("play_type"));
	const toGo = r.number("ydstogo");
	const yardsToGoal = r.number("yardline_100");
	if (!choice || r.number("down") !== FOURTH_DOWN || isExcluded(r)) {
		return undefined;
	}
	if (toGo === undefined || yardsToGoal === undefined) {
		return undefined;
	}
	return {
		toGo,
		yardsToGoal,
		choice,
		converted: r.flag("fourth_down_converted"),
	};
};

export const toTwoPointTry = (
	r: NflReader,
	season: number,
): TwoPointTry | undefined => {
	const result = r.text("two_point_conv_result");
	if (!r.flag("two_point_attempt") || result === "") {
		return undefined;
	}
	return {
		team: `${season}|${r.text("posteam")}`,
		success: result === "success",
	};
};
