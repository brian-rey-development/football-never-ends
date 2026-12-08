import {
	bucketFourthDownDistance,
	bucketFourthDownScore,
	bucketFourthDownZone,
	averageKickerMakeProbability,
	forcedPlay,
	shouldNeverPunt,
	type OvertimeState,
	type RuleState,
	DOWN_COUNT,
	fourthDownPhase,
	type FourthDownValueSpot,
	type TimePhase,
} from "@fne/football/sim";
import { SEASONS, nflTimePhase, readNflRows, seasonPath } from "./nflCache.ts";
import { NFL_PERIODS, NFL_QUARTER_MINUTES } from "./constants.ts";
import type { RowReader } from "./rowReader.ts";
import type { Cell } from "./counts.ts";

const SECONDS_PER_MINUTE = 60;
const FIRST_OVERTIME_POSSESSION = 0;
const SECOND_OVERTIME_POSSESSION = 1;

export const COLUMNS = [
	"season_type",
	"season",
	"game_id",
	"drive",
	"play_type",
	"down",
	"ydstogo",
	"yardline_100",
	"qb_kneel",
	"qb_spike",
	"two_point_attempt",
	"score_differential",
	"qtr",
	"posteam",
	"posteam_timeouts_remaining",
	"quarter_seconds_remaining",
] as const;

// Read on top of COLUMNS only where a decision is also valued
const VALUE_COLUMNS = [
	"game_seconds_remaining",
	"defteam_timeouts_remaining",
] as const;
const FULL_TIMEOUTS = 3;

export type Choice = "go" | "fieldGoal" | "punt";
export type Row = RowReader<(typeof COLUMNS)[number]>;
export type Decision = {
	choice: Choice;
	team: string;
	season: number;
	cell: Cell;
	timePhase: TimePhase;
	quarter: number;
	spot: FourthDownValueSpot | undefined;
};

type DecisionRow = RowReader<
	(typeof COLUMNS)[number] | (typeof VALUE_COLUMNS)[number]
>;

const CHOICES: Record<string, Choice> = {
	pass: "go",
	run: "go",
	punt: "punt",
	field_goal: "fieldGoal",
};

export const isCountable = (row: Row) =>
	row.text("season_type") === "REG" &&
	row.number("down") === DOWN_COUNT &&
	Object.hasOwn(CHOICES, row.text("play_type")) &&
	!row.flag("qb_kneel") &&
	!row.flag("qb_spike") &&
	!row.flag("two_point_attempt");

export const overtimeStateOf = (
	quarter: number,
	drive: number,
	firstOvertimeDrive: number | undefined,
): OvertimeState => {
	if (quarter <= NFL_PERIODS || firstOvertimeDrive === undefined) {
		return undefined;
	}
	const possession = drive - firstOvertimeDrive;
	if (possession <= FIRST_OVERTIME_POSSESSION) {
		return "firstPossession";
	}
	return possession === SECOND_OVERTIME_POSSESSION
		? "secondPossession"
		: "bothTeamsPossessed";
};

export type Parsed = {
	toGo: number;
	yardsToGoal: number;
	scoreDiff: number;
	quarter: number;
	seconds: number;
	timeouts: number;
	drive: number;
};

export const parseRow = (row: Row): Parsed | undefined => {
	const parsed = {
		toGo: row.number("ydstogo"),
		yardsToGoal: row.number("yardline_100"),
		scoreDiff: row.number("score_differential"),
		quarter: row.number("qtr"),
		seconds: row.number("quarter_seconds_remaining"),
		timeouts: row.number("posteam_timeouts_remaining"),
		drive: row.number("drive"),
	};
	return Object.values(parsed).includes(undefined)
		? undefined
		: (parsed as Parsed);
};

// Mirrors what getPlayType would see in the same spot, with the league-average sim kicker deciding whether a kick is makeable, so the table only holds spots the simulation does not decide by rule
export const toRuleState = (
	p: Parsed,
	firstOvertimeDrive: number | undefined,
): RuleState => ({
	down: DOWN_COUNT,
	quarter: p.quarter,
	numPeriods: NFL_PERIODS,
	minutesLeft: p.seconds / SECONDS_PER_MINUTE,
	quarterMinutes: NFL_QUARTER_MINUTES,
	scoreDiff: p.scoreDiff,
	probMakeFieldGoal: averageKickerMakeProbability(p.yardsToGoal),
	periodEndsWithKickoff: p.quarter % 2 === 0 || p.quarter > NFL_PERIODS,
	suddenDeath: false,
	overtimeState: overtimeStateOf(p.quarter, p.drive, firstOvertimeDrive),
	timeouts: p.timeouts,
});

const valueSpot = (
	row: DecisionRow,
	p: Parsed,
): FourthDownValueSpot | undefined => {
	const secondsLeft = row.number("game_seconds_remaining");
	if (secondsLeft === undefined) {
		return undefined;
	}
	return {
		toGo: p.toGo,
		yardsToGoal: p.yardsToGoal,
		scoreDiff: p.scoreDiff,
		secondsLeft,
		timeoutsOffense: p.timeouts,
		timeoutsDefense: row.number("defteam_timeouts_remaining") ?? FULL_TIMEOUTS,
		probMakeFieldGoal: averageKickerMakeProbability(p.yardsToGoal),
	};
};

const toDecision = (
	row: DecisionRow,
	firstOvertimeDrive: number | undefined,
): Decision | undefined => {
	const choice = CHOICES[row.text("play_type")];
	const p = parseRow(row);
	if (!choice || !isCountable(row) || !p) {
		return undefined;
	}
	const state = toRuleState(p, firstOvertimeDrive);
	if (forcedPlay(state) !== undefined || shouldNeverPunt(state)) {
		return undefined;
	}
	const timePhase = nflTimePhase(p.quarter, p.seconds);
	return {
		choice,
		team: row.text("posteam"),
		season: Number(row.text("season")),
		cell: [
			bucketFourthDownDistance(p.toGo),
			bucketFourthDownZone(p.yardsToGoal),
			bucketFourthDownScore(p.scoreDiff),
			fourthDownPhase(timePhase),
		],
		timePhase,
		quarter: p.quarter,
		spot: valueSpot(row, p),
	};
};

export const readDecisions = async () => {
	const decisions: Decision[] = [];
	for (const season of SEASONS) {
		const firstOvertimeDrive = new Map<string, number>();
		const columns = [...COLUMNS, ...VALUE_COLUMNS];
		for await (const row of readNflRows(seasonPath(season), columns)) {
			const drive = row.number("drive");
			const game = row.text("game_id");
			if (row.number("qtr") === NFL_PERIODS + 1 && drive !== undefined) {
				const first = firstOvertimeDrive.get(game) ?? drive;
				firstOvertimeDrive.set(game, Math.min(first, drive));
			}
			const decision = toDecision(row, firstOvertimeDrive.get(game));
			if (decision) {
				decisions.push(decision);
			}
		}
	}
	return decisions;
};
