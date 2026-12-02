import { clamp } from "@fne/kernel";
import type { TeamNum } from "../playByPlay.ts";
import type { Pair } from "./playValue.ts";

export type PlayKind =
	| "pass"
	| "sack"
	| "run"
	| "kneel"
	| "punt"
	| "fieldGoal"
	| "kickoff"
	| "conversion"
	| "penalty"
	| "other";

export type DriveResult =
	| "Touchdown"
	| "Field goal"
	| "Missed FG"
	| "Punt"
	| "Interception"
	| "Fumble"
	| "Downs"
	| "Safety"
	| "End of half"
	| "End of game"
	| "In progress";

export const SCRIMMAGE_KINDS: ReadonlySet<PlayKind> = new Set([
	"pass",
	"sack",
	"run",
	"kneel",
]);

// What the drive rules read from a play, so the live screen and the engine group the same snaps the same way
export type DrivePlay = {
	id: number;
	t: TeamNum;
	kind: PlayKind;
	quarter: number;
	elapsed: number;
	down: number;
	scrimmage: number;
	yards: number;
	touchdown: boolean;
	turnover: boolean;
	intercepted: boolean;
	points: Pair<number>;
	closed: boolean;
};

export type DriveInfo = { numPeriods: number };

const SECONDS_PER_MINUTE = 60;

export const elapsedSeconds = (
	quarter: number,
	clock: number,
	{ quarterLength }: { quarterLength: number },
) =>
	((quarter - 1) * quarterLength + (quarterLength - clock)) *
	SECONDS_PER_MINUTE;

export type DriveSummary = {
	id: number;
	t: TeamNum;
	quarter: number;
	start: number;
	end: number;
	plays: number;
	yards: number;
	seconds: number;
	result: DriveResult;
	playIds: number[];
};

const DRIVE_KINDS: ReadonlySet<PlayKind> = new Set([
	...SCRIMMAGE_KINDS,
	"punt",
	"fieldGoal",
	"penalty",
]);
const COUNTED_KINDS: ReadonlySet<PlayKind> = new Set([
	...SCRIMMAGE_KINDS,
	"fieldGoal",
]);
// The snap waiting for its play has no kind yet, but it already belongs to a drive
const onDrive = (play: DrivePlay) =>
	DRIVE_KINDS.has(play.kind) || (play.kind === "other" && !play.closed);

const FIELD_GOAL_POINTS = 3;
const SAFETY_POINTS = 2;
const LAST_DOWN = 4;
const FIELD_LENGTH = 100;

const other = (t: TeamNum): TeamNum => (t === 0 ? 1 : 0);

const half = (quarter: number, { numPeriods }: DriveInfo) =>
	quarter <= numPeriods / 2 ? 0 : quarter <= numPeriods ? 1 : quarter;

const turnoverResult = (play: DrivePlay): DriveResult =>
	play.intercepted ? "Interception" : "Fumble";

const scoringResult = (play: DrivePlay): DriveResult | undefined => {
	if (play.touchdown) {
		return "Touchdown";
	}
	if (play.turnover) {
		return turnoverResult(play);
	}
	if (play.points[other(play.t)] === SAFETY_POINTS) {
		return "Safety";
	}
	if (play.kind === "fieldGoal") {
		return play.points[play.t] === FIELD_GOAL_POINTS
			? "Field goal"
			: "Missed FG";
	}
	return play.kind === "punt" ? "Punt" : undefined;
};

export type DriveContext = DriveInfo & { over: boolean };

const endResult = (
	last: DrivePlay,
	next: DrivePlay | undefined,
	info: DriveContext,
): DriveResult => {
	if (!next) {
		return info.over ? "End of game" : "In progress";
	}
	if (half(next.quarter, info) !== half(last.quarter, info)) {
		return last.quarter >= info.numPeriods ? "End of game" : "End of half";
	}
	return last.down === LAST_DOWN ? "Downs" : "End of half";
};

const endSpot = (last: DrivePlay, next: DrivePlay | undefined) => {
	if (last.touchdown) {
		return FIELD_LENGTH;
	}
	if (next && next.t === last.t && onDrive(next)) {
		return next.scrimmage;
	}
	return clamp(last.scrimmage + last.yards, 0, FIELD_LENGTH);
};

const buildDrive = (
	id: number,
	plays: DrivePlay[],
	next: DrivePlay | undefined,
	info: DriveContext,
): DriveSummary => {
	const first = plays[0]!;
	const last = plays.at(-1)!;
	const end = endSpot(last, next);
	return {
		id,
		t: first.t,
		quarter: first.quarter,
		start: first.scrimmage,
		end,
		plays: plays.filter((p) => COUNTED_KINDS.has(p.kind)).length,
		yards: end - first.scrimmage,
		seconds: Math.max(0, (next?.elapsed ?? last.elapsed) - first.elapsed),
		result: scoringResult(last) ?? endResult(last, next, info),
		playIds: plays.map((p) => p.id),
	};
};

const continues = (group: DrivePlay[], play: DrivePlay, info: DriveInfo) => {
	const last = group.at(-1);
	return (
		last !== undefined &&
		last.t === play.t &&
		half(last.quarter, info) === half(play.quarter, info) &&
		scoringResult(last) === undefined
	);
};

const groupDrives = (plays: readonly DrivePlay[], info: DriveInfo) => {
	const groups: DrivePlay[][] = [];
	for (const play of plays) {
		if (!onDrive(play)) {
			groups.push([]);
		} else if (continues(groups.at(-1) ?? [], play, info)) {
			groups.at(-1)!.push(play);
		} else {
			groups.push([play]);
		}
	}
	return groups.filter((g) => g.length > 0);
};

export const toDrives = (
	allPlays: readonly DrivePlay[],
	info: DriveContext,
): DriveSummary[] => {
	const plays = allPlays.filter((p) => p.kind !== "other" || !p.closed);
	const byId = new Map(plays.map((p, i) => [p.id, i]));
	return groupDrives(plays, info).map((group, i) => {
		const lastIndex = byId.get(group.at(-1)!.id)!;
		return buildDrive(i, group, plays[lastIndex + 1], info);
	});
};
